import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  buildDecisionQuestions,
  buildEvaluationInput,
  isMultiSpeakerText,
  parseDecisionsAnswers,
  type RecentTurnContext,
  type VoiceSampleInput,
} from './src/lib/decisions.ts';
import {
  buildEvaluationTurn,
  type Horseman,
  type PartnerId,
} from './src/lib/gottman.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const MAX_AUDIO_BYTES = 12 * 1024 * 1024;
const MAX_VOICE_SAMPLE_BYTES = 2 * 1024 * 1024;
const MAX_TEXT_LENGTH = 4000;
const MAX_VOICE_PROFILES = 200;
const VOICE_PROFILE_TTL_MS = 2 * 60 * 60 * 1000;
const DECISIONS_TIMEOUT_MS = 15_000;

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/flac',
  'audio/m4a',
  'audio/x-m4a',
]);

function normalizeMimeType(rawMime: string): string {
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME_TYPES.has(base)) {
    return base === 'audio/mp3' ? 'audio/mpeg' : base === 'audio/x-wav' ? 'audio/wav' : base;
  }
  return 'audio/webm';
}

interface CachedVoiceProfile {
  partnerA: VoiceSampleInput;
  partnerB: VoiceSampleInput;
  expiresAt: number;
}

const voiceProfileCache = new Map<string, CachedVoiceProfile>();

function pruneVoiceProfiles(now: number): void {
  for (const [id, entry] of voiceProfileCache.entries()) {
    if (entry.expiresAt <= now) {
      voiceProfileCache.delete(id);
    }
  }
  while (voiceProfileCache.size >= MAX_VOICE_PROFILES) {
    const oldestKey = voiceProfileCache.keys().next().value;
    if (!oldestKey) break;
    voiceProfileCache.delete(oldestKey);
  }
}

function getCachedVoiceProfile(id: string): CachedVoiceProfile | null {
  const now = Date.now();
  const entry = voiceProfileCache.get(id);
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    voiceProfileCache.delete(id);
    return null;
  }
  // Refresh LRU order and sliding TTL on hit
  entry.expiresAt = now + VOICE_PROFILE_TTL_MS;
  voiceProfileCache.delete(id);
  voiceProfileCache.set(id, entry);
  return entry;
}

let cachedClient: { apiKey: string; client: GoogleGenAI } | null = null;

function getDecisionsClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (cachedClient && cachedClient.apiKey === apiKey) {
    return cachedClient.client;
  }
  const client = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedClient = { apiKey, client };
  return client;
}

interface IncomingVoiceSample {
  data?: string;
  mimeType?: string;
}

interface EvaluateRequestBody {
  partnerAName?: string;
  partnerBName?: string;
  fallbackSpeakerId?: PartnerId;
  topic?: string;
  activeCardPrompt?: string;
  text?: string;
  audio?: { data?: string; mimeType?: string };
  voiceProfileId?: string;
  voiceSamples?: {
    partner_a?: IncomingVoiceSample | null;
    partner_b?: IncomingVoiceSample | null;
  };
  recentContext?: Array<{
    speakerName: string;
    role: 'speaker' | 'listener';
    zone: string;
    headline: string;
    horseman?: Horseman;
    repairDetected?: boolean;
    excerpt?: string;
  }>;
}

const VALID_HORSEMEN = new Set<Horseman>([
  'none',
  'criticism',
  'contempt',
  'defensiveness',
  'stonewalling',
]);

const app = express();
app.use(express.json({ limit: '16mb' }));
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err && typeof err === 'object' && 'type' in err) {
      const errType = (err as { type?: unknown }).type;
      if (errType === 'entity.too.large') {
        res.status(413).json({ error: 'Request payload is too large.' });
        return;
      }
      if (errType === 'entity.parse.failed') {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
    }
    next(err);
  }
);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/voice-profile', (req, res) => {
  const body = (req.body || {}) as {
    partner_a?: IncomingVoiceSample | null;
    partner_b?: IncomingVoiceSample | null;
  };

  const sampleAData = typeof body.partner_a?.data === 'string' ? body.partner_a.data.trim() : '';
  const sampleBData = typeof body.partner_b?.data === 'string' ? body.partner_b.data.trim() : '';

  if (!sampleAData || !sampleBData) {
    res.status(400).json({
      error: 'Both partner_a and partner_b voice samples are required.',
    });
    return;
  }

  if (sampleAData.length > MAX_VOICE_SAMPLE_BYTES || sampleBData.length > MAX_VOICE_SAMPLE_BYTES) {
    res.status(400).json({
      error: 'Voice calibration sample is too large. Please re-record a 3-second clip.',
    });
    return;
  }

  const now = Date.now();
  pruneVoiceProfiles(now);

  const voiceProfileId = crypto.randomUUID();
  voiceProfileCache.set(voiceProfileId, {
    partnerA: {
      data: sampleAData,
      mimeType: body.partner_a?.mimeType ? normalizeMimeType(body.partner_a.mimeType) : 'audio/webm',
    },
    partnerB: {
      data: sampleBData,
      mimeType: body.partner_b?.mimeType ? normalizeMimeType(body.partner_b.mimeType) : 'audio/webm',
    },
    expiresAt: now + VOICE_PROFILE_TTL_MS,
  });

  res.json({ voiceProfileId });
});

app.post('/api/evaluate', async (req, res) => {
  const startTime = Date.now();
  const body = (req.body || {}) as EvaluateRequestBody;
  const partnerAName = String(body.partnerAName || 'Partner A').trim().slice(0, 40);
  const partnerBName = String(body.partnerBName || 'Partner B').trim().slice(0, 40);
  const fallbackSpeakerId: PartnerId =
    body.fallbackSpeakerId === 'partner_b' ? 'partner_b' : 'partner_a';
  const topic = String(body.topic || 'General relationship check-in').trim().slice(0, 120);
  const activeCardPrompt =
    typeof body.activeCardPrompt === 'string' && body.activeCardPrompt.trim()
      ? body.activeCardPrompt.trim().slice(0, 240)
      : undefined;
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, MAX_TEXT_LENGTH) : '';
  const audioData = typeof body.audio?.data === 'string' ? body.audio.data.trim() : '';
  const audioMime = body.audio?.mimeType ? normalizeMimeType(body.audio.mimeType) : 'audio/webm';

  if (!text && !audioData) {
    res.status(400).json({
      error: 'Provide either a spoken audio clip or a conversation message to evaluate.',
    });
    return;
  }

  if (audioData.length > MAX_AUDIO_BYTES) {
    res.status(400).json({
      error: 'Audio clip is too large. Please keep check-ins under 30 seconds.',
    });
    return;
  }

  const inlineSampleA =
    typeof body.voiceSamples?.partner_a?.data === 'string'
      ? body.voiceSamples.partner_a.data.trim()
      : '';
  const inlineSampleB =
    typeof body.voiceSamples?.partner_b?.data === 'string'
      ? body.voiceSamples.partner_b.data.trim()
      : '';

  if (
    inlineSampleA.length > MAX_VOICE_SAMPLE_BYTES ||
    inlineSampleB.length > MAX_VOICE_SAMPLE_BYTES
  ) {
    res.status(400).json({
      error: 'Voice calibration sample is too large. Please re-record a 3-second clip.',
    });
    return;
  }

  // Only resolve/attach voice profiles on audio turns
  let resolvedVoiceSamples:
    | { partner_a: VoiceSampleInput; partner_b: VoiceSampleInput }
    | undefined;

  if (audioData) {
    const requestedProfileId =
      typeof body.voiceProfileId === 'string' ? body.voiceProfileId.trim() : '';
    if (requestedProfileId) {
      const cached = getCachedVoiceProfile(requestedProfileId);
      if (cached) {
        resolvedVoiceSamples = {
          partner_a: cached.partnerA,
          partner_b: cached.partnerB,
        };
      } else if (!inlineSampleA || !inlineSampleB) {
        res.status(410).json({
          error: 'Voice profile expired.',
          code: 'VOICE_PROFILE_EXPIRED',
        });
        return;
      }
    }

    if (!resolvedVoiceSamples && inlineSampleA && inlineSampleB) {
      resolvedVoiceSamples = {
        partner_a: {
          data: inlineSampleA,
          mimeType: body.voiceSamples?.partner_a?.mimeType
            ? normalizeMimeType(body.voiceSamples.partner_a.mimeType)
            : 'audio/webm',
        },
        partner_b: {
          data: inlineSampleB,
          mimeType: body.voiceSamples?.partner_b?.mimeType
            ? normalizeMimeType(body.voiceSamples.partner_b.mimeType)
            : 'audio/webm',
        },
      };
    }
  }

  const decisionsAi = getDecisionsClient();
  if (!decisionsAi) {
    res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const recentContext: RecentTurnContext[] = Array.isArray(body.recentContext)
    ? body.recentContext
        .filter((c): c is NonNullable<EvaluateRequestBody['recentContext']>[number] =>
          Boolean(c && typeof c === 'object')
        )
        .slice(-4)
        .map((c) => ({
          speakerName: String(c.speakerName || 'Partner').slice(0, 40),
          role: c.role === 'listener' ? 'listener' : 'speaker',
          zone: String(c.zone || 'green').slice(0, 16),
          headline: String(c.headline || '').slice(0, 80),
          ...(c.horseman && VALID_HORSEMEN.has(c.horseman) ? { horseman: c.horseman } : {}),
          ...(c.repairDetected ? { repairDetected: true } : {}),
          ...(c.excerpt ? { excerpt: String(c.excerpt).slice(0, 120) } : {}),
        }))
    : [];

  const isDialogueText = !audioData && isMultiSpeakerText(text, partnerAName, partnerBName);
  const { inputBlocks, hasAudio, hasVoiceSamples } = buildEvaluationInput({
    partnerAName,
    partnerBName,
    fallbackSpeakerId,
    topic,
    activeCardPrompt,
    text: text || undefined,
    audio: audioData ? { data: audioData, mimeType: audioMime } : null,
    voiceSamples: resolvedVoiceSamples,
    recentContext,
  });

  const questions = buildDecisionQuestions({
    hasAudio,
    isDialogueText,
    partnerAName,
    partnerBName,
  });
  const questionCount = Object.keys(questions).length;

  const controller = new AbortController();
  let clientClosed = false;
  const handleClose = () => {
    if (!res.writableEnded) {
      clientClosed = true;
      controller.abort();
    }
  };
  res.on('close', handleClose);

  try {
    const decisionsStart = Date.now();
    const result = await decisionsAi.decisions.create(
      {
        model: 'gemini-decision-2',
        input: inputBlocks,
        questions,
      },
      {
        signal: controller.signal,
        timeout_ms: DECISIONS_TIMEOUT_MS,
        retries: {
          strategy: 'attempt-count-backoff',
          maxRetries: 1,
          backoff: {
            initialInterval: 250,
            maxInterval: 1000,
            exponent: 2,
            maxElapsedTime: 3000,
          },
          retryConnectionErrors: true,
        },
      }
    );
    const decisionsMs = Date.now() - decisionsStart;

    if (!result.answers) {
      const totalMs = Date.now() - startTime;
      res.setHeader('Server-Timing', `decisions;dur=${decisionsMs}, total;dur=${totalMs}`);
      res.status(422).json({
        error:
          'The Decisions API did not return evaluations for this segment. Try rephrasing or speaking again.',
        feedback: result.prompt_feedback ?? null,
      });
      return;
    }

    const parsed = parseDecisionsAnswers(result.answers as Record<string, unknown>, {
      fallbackSpeakerId,
      hasAudio,
      hasText: Boolean(text),
      isDialogueText,
    });

    const totalMs = Date.now() - startTime;
    res.setHeader('Server-Timing', `decisions;dur=${decisionsMs}, total;dur=${totalMs}`);

    if (parsed.skipped) {
      res.json({
        turn: null,
        skippedReason: parsed.reason,
        usedVoiceSamples: hasVoiceSamples,
        latencyMs: totalMs,
      });
      return;
    }

    const turn = buildEvaluationTurn({
      id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      source: hasAudio ? 'audio' : 'text',
      excerpt: text ? text.slice(0, 220) : undefined,
      fallbackSpeakerId,
      hasVoiceSamples,
      raw: parsed.raw,
      latencyMs: totalMs,
    });

    res.json({
      turn,
      usedVoiceSamples: hasVoiceSamples,
      questionCount,
      latencyMs: totalMs,
    });
  } catch (err: unknown) {
    if (clientClosed || (controller.signal.aborted && !res.writableEnded)) {
      return;
    }
    console.error('Decisions API evaluation error:', err);
    const status =
      err &&
      typeof err === 'object' &&
      'status' in err &&
      typeof (err as { status: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 502;
    const resolvedStatus = status >= 400 && status < 600 ? status : 502;
    const message =
      resolvedStatus < 500 && err instanceof Error
        ? err.message
        : 'Unable to evaluate conversation segment right now.';
    res.status(resolvedStatus).json({ error: message });
  } finally {
    res.off('close', handleClose);
  }
});

async function startServer() {
  const httpServer = http.createServer(app);
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'Not found' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      console.warn('Production dist/ directory not found. Run `npm run build` first.');
      app.use('/api', (_req, res) => {
        res.status(404).json({ error: 'Not found' });
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Attune server listening on http://localhost:${PORT}`);
  });
}

startServer();
