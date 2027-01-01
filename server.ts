import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  buildEvaluationTurn,
  FLOODING_RISK_CRITERIA,
  LISTENER_HEALTH_CRITERIA,
  SPEAKER_HEALTH_CRITERIA,
  type Horseman,
  type ListenerCueKey,
  type PartnerId,
  type RawDecisionsOutput,
  type SpeakerCueKey,
} from './src/lib/gottman.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const MAX_AUDIO_BYTES = 12 * 1024 * 1024;
const MAX_VOICE_SAMPLE_BYTES = 2 * 1024 * 1024;
const MAX_TEXT_LENGTH = 4000;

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

const HORSEMAN_VALUES: readonly Horseman[] = [
  'none',
  'criticism',
  'contempt',
  'defensiveness',
  'stonewalling',
];

const SPEAKER_CUE_VALUES: readonly SpeakerCueKey[] = [
  'affirm_keep_going',
  'use_i_statement',
  'state_positive_need',
  'stick_to_one_topic',
  'drop_sarcasm_reset',
  'take_responsibility',
  'offer_repair',
  'take_20_min_break',
];

const LISTENER_CUE_VALUES: readonly ListenerCueKey[] = [
  'affirm_attuned',
  'paraphrase_back',
  'validate_feelings',
  'drop_defenses',
  'accept_repair',
  'ask_dream_underneath',
  'stay_present',
  'take_20_min_break',
];

function asNoul(answer: unknown, fallback = 0.5): number {
  if (
    answer &&
    typeof answer === 'object' &&
    'type' in answer &&
    (answer as { type: string }).type === 'noul' &&
    'noul' in answer &&
    typeof (answer as { noul: unknown }).noul === 'number'
  ) {
    return (answer as { noul: number }).noul;
  }
  return fallback;
}

function asScore(answer: unknown, fallback = 2): number {
  if (
    answer &&
    typeof answer === 'object' &&
    'type' in answer &&
    (answer as { type: string }).type === 'score' &&
    'score' in answer &&
    typeof (answer as { score: unknown }).score === 'number'
  ) {
    return (answer as { score: number }).score;
  }
  return fallback;
}

function asChoice<T extends string>(
  answer: unknown,
  allowed: readonly T[],
  fallback: T
): { choice: T; confidence: number } {
  if (
    answer &&
    typeof answer === 'object' &&
    'type' in answer &&
    (answer as { type: string }).type === 'choice' &&
    'choice' in answer &&
    typeof (answer as { choice: unknown }).choice === 'string'
  ) {
    const c = (answer as { choice: string }).choice as T;
    const conf =
      'confidence' in answer && typeof (answer as { confidence: unknown }).confidence === 'number'
        ? (answer as { confidence: number }).confidence
        : 0.5;
    if (allowed.includes(c)) {
      return { choice: c, confidence: conf };
    }
  }
  return { choice: fallback, confidence: 0 };
}

type InputBlock =
  | { type: 'text'; text: string }
  | { type: 'audio'; data: string; mime_type: string };

interface IncomingVoiceSample {
  data?: string;
  mimeType?: string;
}

interface EvaluateRequestBody {
  partnerAName?: string;
  partnerBName?: string;
  fallbackSpeakerId?: PartnerId;
  topic?: string;
  text?: string;
  audio?: { data?: string; mimeType?: string };
  voiceSamples?: {
    partner_a?: IncomingVoiceSample | null;
    partner_b?: IncomingVoiceSample | null;
  };
  recentContext?: Array<{
    speakerName: string;
    role: 'speaker' | 'listener';
    zone: string;
    headline: string;
    excerpt?: string;
  }>;
}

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

app.post('/api/evaluate', async (req, res) => {
  const startTime = Date.now();
  const decisionsAi = getDecisionsClient();
  if (!decisionsAi) {
    res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const body = (req.body || {}) as EvaluateRequestBody;
  const partnerAName = String(body.partnerAName || 'Partner A').trim().slice(0, 40);
  const partnerBName = String(body.partnerBName || 'Partner B').trim().slice(0, 40);
  const fallbackSpeakerId: PartnerId =
    body.fallbackSpeakerId === 'partner_b' ? 'partner_b' : 'partner_a';
  const topic = String(body.topic || 'General relationship check-in').trim().slice(0, 120);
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

  const sampleA =
    typeof body.voiceSamples?.partner_a?.data === 'string'
      ? body.voiceSamples.partner_a.data.trim()
      : '';
  const sampleAMime = body.voiceSamples?.partner_a?.mimeType
    ? normalizeMimeType(body.voiceSamples.partner_a.mimeType)
    : 'audio/webm';
  const sampleB =
    typeof body.voiceSamples?.partner_b?.data === 'string'
      ? body.voiceSamples.partner_b.data.trim()
      : '';
  const sampleBMime = body.voiceSamples?.partner_b?.mimeType
    ? normalizeMimeType(body.voiceSamples.partner_b.mimeType)
    : 'audio/webm';

  if (sampleA.length > MAX_VOICE_SAMPLE_BYTES || sampleB.length > MAX_VOICE_SAMPLE_BYTES) {
    res.status(400).json({
      error: 'Voice calibration sample is too large. Please re-record a 3-second clip.',
    });
    return;
  }

  const hasVoiceSamples = Boolean(audioData && sampleA && sampleB);

  const fallbackSpeakerName = fallbackSpeakerId === 'partner_a' ? partnerAName : partnerBName;
  const fallbackListenerName = fallbackSpeakerId === 'partner_a' ? partnerBName : partnerAName;

  const contextLines = Array.isArray(body.recentContext)
    ? body.recentContext
        .filter((c): c is NonNullable<EvaluateRequestBody['recentContext']>[number] =>
          Boolean(c && typeof c === 'object')
        )
        .slice(-4)
        .map((c) => {
          const speaker = String(c.speakerName || 'Partner').slice(0, 40);
          const zoneLabel = String(c.zone || 'green').slice(0, 16);
          const headline = String(c.headline || '').slice(0, 80);
          const snippet = c.excerpt ? ` "${String(c.excerpt).slice(0, 120)}"` : '';
          return `- ${speaker} (${zoneLabel}, ${headline})${snippet}`;
        })
    : [];

  const inputBlocks: InputBlock[] = [
    {
      type: 'text',
      text:
        JSON.stringify({
          framework: 'Gottman Institute & Fight Right (Speaker-Listener Method)',
          topic,
          partner_a: {
            name: partnerAName,
            default_role: fallbackSpeakerId === 'partner_a' ? 'speaker' : 'listener',
          },
          partner_b: {
            name: partnerBName,
            default_role: fallbackSpeakerId === 'partner_b' ? 'speaker' : 'listener',
          },
          currently_assigned_speaker: fallbackSpeakerName,
          currently_assigned_listener: fallbackListenerName,
          has_reference_voice_samples: hasVoiceSamples,
          recent_turns: contextLines,
        }) + '\n',
    },
  ];

  if (hasVoiceSamples && sampleA && sampleB) {
    inputBlocks.push({
      type: 'text',
      text: `Reference voice sample for partner_a (${partnerAName}):\n`,
    });
    inputBlocks.push({ type: 'audio', data: sampleA, mime_type: sampleAMime });
    inputBlocks.push({
      type: 'text',
      text: `\nReference voice sample for partner_b (${partnerBName}):\n`,
    });
    inputBlocks.push({ type: 'audio', data: sampleB, mime_type: sampleBMime });
  }

  if (audioData) {
    inputBlocks.push({
      type: 'text',
      text: '\nCurrent live conversation audio segment to evaluate (assess both vocal tone/prosody and spoken words):\n',
    });
    inputBlocks.push({ type: 'audio', data: audioData, mime_type: audioMime });
  }

  if (text) {
    inputBlocks.push({
      type: 'text',
      text:
        `\nCurrent conversation turn text from ${fallbackSpeakerName}:\n` +
        JSON.stringify({ utterance: text }),
    });
  }

  try {
    const result = await decisionsAi.decisions.create({
      model: 'gemini-decision-2',
      input: inputBlocks,
      questions: {
        attributed_speaker: {
          type: 'choice',
          instructions:
            'Which partner is predominantly speaking in the current conversation segment? If reference voice samples for partner_a and partner_b are included, match by vocal timbre and pitch. Otherwise use the assigned speaker and conversational cues.',
          criteria: {
            partner_a: `Predominantly ${partnerAName} (partner_a) speaking.`,
            partner_b: `Predominantly ${partnerBName} (partner_b) speaking.`,
            both_overlapping: 'Both partners are speaking over each other or interrupting simultaneously.',
            unclear: 'Silence, ambient noise, or cannot distinguish the speaker.',
          },
        },
        is_interrupting: {
          type: 'noul',
          instructions:
            'Does the current segment show overlapping voices, cutting off, or interrupting the other partner before they finished their thought?',
          criteria: {
            true_description: 'Clear interruption, talking over, or cutting off the speaker.',
            false_description: 'Only one person speaks calmly, or there is a respectful pause.',
          },
        },
        speaker_health: {
          type: 'score',
          instructions:
            'Rate the Speaker communication quality in this turn according to Gottman Institute and Fight Right principles (gentle start-up, "I" statements, staying on one issue, respect, positive need).',
          criteria: SPEAKER_HEALTH_CRITERIA,
        },
        speaker_on_topic: {
          type: 'noul',
          instructions:
            'Is the Speaker staying focused on one specific current issue (the stated topic) rather than kitchen-sinking unrelated past grievances?',
          criteria: {
            true_description: 'Focused on one specific, concrete issue or immediate moment.',
            false_description:
              'Brings up multiple old grievances, sweeping generalizations, or unrelated complaints.',
          },
        },
        speaker_gentle_startup: {
          type: 'noul',
          instructions:
            'Is the Speaker using a gentle start-up (expressing their own feelings, "I" statements, or a positive need without blaming or saying "you always/never")?',
          criteria: {
            true_description:
              'Soft, non-blaming phrasing focused on feelings, observations, or a doable request.',
            false_description:
              'Harsh start-up, accusations, character judgments, or "you always/you never" blame.',
          },
        },
        speaker_respectful: {
          type: 'noul',
          instructions:
            'Is the Speaker remaining respectful in both words and vocal tone (free of contempt, sarcasm, mockery, condescension, shouting, or insults)?',
          criteria: {
            true_description:
              'Respectful, calm or earnestly vulnerable tone without superiority or belittling.',
            false_description:
              'Sarcastic, mocking, contemptuous, insulting, condescending, or aggressively hostile.',
          },
        },
        speaker_horseman: {
          type: 'choice',
          instructions:
            'Which of Gottman’s Four Horsemen is most strongly present in the Speaker’s turn, if any?',
          criteria: {
            none: 'Constructive, calm, vulnerable, or neutral speech with none of the Four Horsemen.',
            criticism:
              'Attacking the partner’s character or personality ("you always", "you never", "you are selfish").',
            contempt:
              'Sarcasm, mockery, insults, eye-roll tone, condescension, or moral superiority.',
            defensiveness:
              'Making excuses, counter-blaming, or playing the innocent victim to deflect responsibility.',
            stonewalling:
              'Shutting down, refusing to engage, flat monosyllables, or abruptly walking away.',
          },
        },
        speaker_repair_attempt: {
          type: 'noul',
          instructions:
            'Does the Speaker offer a Gottman repair attempt (apologizing for tone, slowing down, asking to start over, affirming shared love/teamwork, or taking ownership)?',
          criteria: {
            true_description:
              'Active olive branch to lower tension or take responsibility for part of the issue.',
            false_description: 'No repair attempt present; ordinary complaint, neutral turn, or escalation.',
          },
        },
        speaker_cue: {
          type: 'choice',
          instructions:
            'Choose the single most helpful, concise Gottman Fight Right coaching cue to display right now on the Speaker’s half of the table.',
          criteria: {
            affirm_keep_going: 'Speaker is already doing well—gentle, respectful, and on topic.',
            use_i_statement:
              'Speaker is blaming or accusing; cue them to speak from "I" and name their feeling.',
            state_positive_need: 'Speaker states frustration without asking for what they do want.',
            stick_to_one_topic:
              'Speaker is piling on unrelated past issues; narrow back to one topic.',
            drop_sarcasm_reset:
              'Contempt, mockery, or sharp disrespect detected; reset the sentence respectfully.',
            take_responsibility: 'Defensiveness detected; cue them to own a small piece.',
            offer_repair: 'Tension is climbing after a misstep; cue them to offer an olive branch.',
            take_20_min_break:
              'Conversation is flooded or hostile; pause for a 20-minute self-soothing break.',
          },
        },
        listener_health: {
          type: 'score',
          instructions:
            'Rate how well the Listener role is being upheld during this segment (if only the Speaker speaks peacefully, assume the Listener is calmly holding space and rate around 3 unless interruption, defensiveness, dismissal, or stonewalling is evident).',
          criteria: LISTENER_HEALTH_CRITERIA,
        },
        listener_validating: {
          type: 'noul',
          instructions:
            'Is there evidence that the Listener is being receptive, acknowledging, or validating—rather than dismissing or invalidating the Speaker’s perspective?',
          criteria: {
            true_description:
              'Open, receptive silence while Speaker finishes, or explicit validation/paraphrasing.',
            false_description:
              'Dismissing, scoffing, interrupting, contradicting, or invalidating feelings.',
          },
        },
        listener_engaged: {
          type: 'noul',
          instructions:
            'Is the Listener staying emotionally present and engaged rather than stonewalling, checking out, or leaving the conversation?',
          criteria: {
            true_description: 'Present and willing to hear the Speaker out.',
            false_description: 'Shutting down, cold silence, stonewalling, or refusing to participate.',
          },
        },
        listener_non_defensive: {
          type: 'noul',
          instructions:
            'Is the Listener remaining non-defensive (not interrupting to argue, counter-attack, or deflect responsibility)?',
          criteria: {
            true_description: 'No defensive interruption, excuse-making, or counter-blame observed.',
            false_description:
              'Defensive pushback, interrupting, arguing, or counter-accusations observed.',
          },
        },
        listener_cue: {
          type: 'choice',
          instructions:
            'Choose the single most helpful, concise Gottman ATTUNE coaching cue to display right now on the Listener’s half of the table.',
          criteria: {
            affirm_attuned: 'Listener is holding calm, non-defensive space.',
            paraphrase_back:
              'Good moment for the Listener to summarize what they heard in their own words.',
            validate_feelings:
              'Speaker shared vulnerability or frustration; cue Listener to validate the feeling.',
            drop_defenses:
              'Speaker raised a criticism or tension is rising; remind Listener not to counter-attack yet.',
            accept_repair: 'Speaker offered a repair attempt; cue Listener to receive it warmly.',
            ask_dream_underneath:
              'Speaker hinted at a core value, fear, or personal dream; invite curiosity.',
            stay_present:
              'Risk of shutting down or stonewalling; cue Listener to stay present or signal a break.',
            take_20_min_break:
              'Flooding or severe hostility; take a structured 20-minute self-soothing break.',
          },
        },
        flooding_risk: {
          type: 'score',
          instructions:
            'Assess the physiological flooding risk (fight-or-flight escalation) in this moment based on phrasing, hostility, contempt, overlap, and vocal intensity.',
          criteria: FLOODING_RISK_CRITERIA,
        },
        mentions_core_dream: {
          type: 'noul',
          instructions:
            'Does this turn reveal a deeper underlying value, personal fear, longing, or life dream beneath the surface conflict (Gottman "Dreams Within Conflict")?',
          criteria: {
            true_description:
              'Expresses why something matters deeply (safety, belonging, autonomy, fairness, connection, rest).',
            false_description:
              'Purely logistical comment, surface attack, or brief remark without deeper meaning.',
          },
        },
        conversation_zone: {
          type: 'choice',
          instructions: 'Classify the overall momentary health zone of this couples conversation segment.',
          criteria: {
            green_steady: 'Respectful, constructive, calm, or genuine repair attempt.',
            yellow_caution:
              'Tension, criticism, mild defensiveness, or drifting off topic; needs softening.',
            red_pause: 'Contempt, insults, hostility, severe escalation, or flooding; pause immediately.',
          },
        },
      },
    });

    if (!result.answers) {
      res.status(422).json({
        error:
          'The Decisions API did not return evaluations for this segment. Try rephrasing or speaking again.',
        feedback: result.prompt_feedback ?? null,
      });
      return;
    }

    const ans = result.answers;
    const attributed = asChoice(
      ans.attributed_speaker,
      ['partner_a', 'partner_b', 'both_overlapping', 'unclear'] as const,
      fallbackSpeakerId
    );
    const horseman = asChoice(ans.speaker_horseman, HORSEMAN_VALUES, 'none');
    const speakerCue = asChoice(ans.speaker_cue, SPEAKER_CUE_VALUES, 'affirm_keep_going');
    const listenerCue = asChoice(ans.listener_cue, LISTENER_CUE_VALUES, 'affirm_attuned');
    const zone = asChoice(
      ans.conversation_zone,
      ['green_steady', 'yellow_caution', 'red_pause'] as const,
      'green_steady'
    );

    const raw: RawDecisionsOutput = {
      attributedSpeaker: attributed.choice,
      attributedSpeakerConfidence: attributed.confidence,
      isInterrupting: asNoul(ans.is_interrupting, 0.1),

      speakerHealth: asScore(ans.speaker_health, 3),
      speakerOnTopic: asNoul(ans.speaker_on_topic, 0.75),
      speakerGentleStartup: asNoul(ans.speaker_gentle_startup, 0.75),
      speakerRespectful: asNoul(ans.speaker_respectful, 0.85),
      speakerHorseman: horseman.choice,
      speakerHorsemanConfidence: horseman.confidence,
      speakerRepairAttempt: asNoul(ans.speaker_repair_attempt, 0.05),
      speakerCue: speakerCue.choice,

      listenerHealth: asScore(ans.listener_health, 3),
      listenerValidating: asNoul(ans.listener_validating, 0.7),
      listenerEngaged: asNoul(ans.listener_engaged, 0.85),
      listenerNonDefensive: asNoul(ans.listener_non_defensive, 0.8),
      listenerCue: listenerCue.choice,

      floodingRisk: asScore(ans.flooding_risk, 0.4),
      mentionsCoreDream: asNoul(ans.mentions_core_dream, 0.1),
      conversationZone: zone.choice,
      conversationZoneConfidence: zone.confidence,
    };

    const turn = buildEvaluationTurn({
      id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      source: audioData ? 'audio' : 'text',
      excerpt: text ? text.slice(0, 220) : undefined,
      fallbackSpeakerId,
      hasVoiceSamples,
      raw,
      latencyMs: Date.now() - startTime,
    });

    res.json({ turn, usedVoiceSamples: hasVoiceSamples });
  } catch (err: unknown) {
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
  }
});

async function startServer() {
  const httpServer = http.createServer(app);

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
