import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  FlipVertical2,
  HeartHandshake,
  Layers,
  MessageSquareText,
  Mic,
  MicOff,
  Square,
  X,
} from 'lucide-react';
import {
  blobToBase64,
  pickSupportedAudioMimeType,
  SPEECH_AUDIO_BITRATE,
  SPEECH_AUDIO_CONSTRAINTS,
} from '../lib/audio';
import {
  buildCardTopicLabel,
  type ConversationCard,
} from '../lib/card-deck';
import { PRACTICE_SCENARIOS, REPAIR_PHRASES } from '../lib/fight-right-guide';
import {
  createInitialSnapshot,
  formatDuration,
  summarizeSession,
  type EvaluationTurn,
  type OrientationMode,
  type PartnerId,
  type PartnerProfile,
  type PartnerSnapshot,
  type SessionSummary,
} from '../lib/gottman';
import BreakOverlay from './BreakOverlay';
import CardDeckExperience from './CardDeckExperience';
import PartnerHalf from './PartnerHalf';

interface TabletopSessionProps {
  partnerA: PartnerProfile;
  partnerB: PartnerProfile;
  topic: string;
  initialCard?: ConversationCard | null;
  orientation: OrientationMode;
  onChangeOrientation: (next: OrientationMode) => void;
  onEndSession: (summary: SessionSummary) => void;
}

const MIN_SPEECH_CHUNK_MS = 1800;
const MAX_CHUNK_MS = 6000;
const SILENCE_HANGOVER_MS = 750;
const IDLE_RECYCLE_MS = 4500;
const MIN_ACTIVE_SPEECH_MS = 180;
const METER_UPDATE_INTERVAL_MS = 80;
const BREAK_SECONDS = 20 * 60;

export default function TabletopSession({
  partnerA,
  partnerB,
  topic,
  initialCard = null,
  orientation,
  onChangeOrientation,
  onEndSession,
}: TabletopSessionProps) {
  const [startedAt] = useState<number>(() => Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [activeTopic, setActiveTopic] = useState<string>(topic);
  const [activeCard, setActiveCard] = useState<ConversationCard | null>(initialCard);
  const [activeSpeakerId, setActiveSpeakerId] = useState<PartnerId>(
    partnerA.role === 'speaker' ? 'partner_a' : 'partner_b'
  );
  const [snapshots, setSnapshots] = useState<Record<PartnerId, PartnerSnapshot>>(() => ({
    partner_a: createInitialSnapshot(partnerA.role),
    partner_b: createInitialSnapshot(partnerB.role),
  }));
  const [turns, setTurns] = useState<EvaluationTurn[]>([]);
  const [lastExcerpts, setLastExcerpts] = useState<Partial<Record<PartnerId, string>>>({});
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState<'none' | 'text' | 'repair' | 'cards'>('none');
  const [repairTargetPartner, setRepairTargetPartner] = useState<PartnerId>('partner_a');
  const [textSpeakerId, setTextSpeakerId] = useState<PartnerId>(
    partnerA.role === 'speaker' ? 'partner_a' : 'partner_b'
  );
  const [draftText, setDraftText] = useState('');
  const [breakActive, setBreakActive] = useState(false);
  const [breakRemainingSec, setBreakRemainingSec] = useState(BREAK_SECONDS);
  const [breaksTaken, setBreaksTaken] = useState(0);
  const [returnTimeLabel, setReturnTimeLabel] = useState('');
  const [suggestBreakBanner, setSuggestBreakBanner] = useState(false);

  const micActiveRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const meterFrameRef = useRef<number | null>(null);
  const lastMeterUpdateRef = useRef(0);
  const chunkStartedAtRef = useRef(0);
  const speechDetectedRef = useRef(false);
  const speechDurationMsRef = useRef(0);
  const lastSpeechAtRef = useRef(0);
  const lastTickAtRef = useRef(0);
  const noiseFloorRef = useRef(0.01);
  const activeSpeakerRef = useRef<PartnerId>(activeSpeakerId);
  const turnsRef = useRef<EvaluationTurn[]>(turns);
  const evalSeqRef = useRef(0);
  const inFlightCountRef = useRef(0);
  const abortControllersRef = useRef<Set<AbortController>>(new Set());
  const voiceProfileIdRef = useRef<string | null>(null);
  const voiceProfilePromiseRef = useRef<Promise<string | null> | null>(null);

  useEffect(() => {
    activeSpeakerRef.current = activeSpeakerId;
    setTextSpeakerId(activeSpeakerId);
  }, [activeSpeakerId]);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);

  useEffect(() => {
    if (!breakActive) return;
    const id = window.setInterval(() => {
      setBreakRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [breakActive]);

  useEffect(() => {
    if (drawerOpen === 'none') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen('none');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  const abortInFlightEvaluations = useCallback(() => {
    abortControllersRef.current.forEach((controller) => controller.abort());
    abortControllersRef.current.clear();
    inFlightCountRef.current = 0;
    setIsEvaluating(false);
  }, []);

  const stopMic = useCallback(() => {
    micActiveRef.current = false;
    setMicActive(false);
    setMicLevel(0);
    if (recorderRef.current) {
      const rec = recorderRef.current;
      recorderRef.current = null;
      if (rec.state === 'recording') {
        try {
          rec.stop();
        } catch {
          // Ignore stop errors if stream already ended
        }
      }
    }
    if (meterFrameRef.current !== null) {
      window.cancelAnimationFrame(meterFrameRef.current);
      meterFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopMic();
      abortInFlightEvaluations();
    };
  }, [stopMic, abortInFlightEvaluations]);

  const partnerAName = partnerA.name;
  const partnerBName = partnerB.name;
  const partnerAVoiceSample = partnerA.voiceSample ?? null;
  const partnerBVoiceSample = partnerB.voiceSample ?? null;
  const activeCardPrompt = activeCard?.prompt;

  useEffect(() => {
    voiceProfileIdRef.current = null;
    voiceProfilePromiseRef.current = null;
  }, [partnerAVoiceSample, partnerBVoiceSample]);

  const ensureVoiceProfile = useCallback(async (): Promise<string | null> => {
    if (!partnerAVoiceSample || !partnerBVoiceSample) return null;
    if (voiceProfileIdRef.current) return voiceProfileIdRef.current;
    if (voiceProfilePromiseRef.current) return voiceProfilePromiseRef.current;

    const promise = (async () => {
      try {
        const res = await fetch('/api/voice-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            partner_a: partnerAVoiceSample,
            partner_b: partnerBVoiceSample,
          }),
        });
        if (!res.ok) return null;
        const json = (await res.json()) as { voiceProfileId?: string };
        if (typeof json.voiceProfileId === 'string' && json.voiceProfileId) {
          voiceProfileIdRef.current = json.voiceProfileId;
          return json.voiceProfileId;
        }
        return null;
      } catch {
        return null;
      } finally {
        voiceProfilePromiseRef.current = null;
      }
    })();

    voiceProfilePromiseRef.current = promise;
    return promise;
  }, [partnerAVoiceSample, partnerBVoiceSample]);

  const evaluatePayload = useCallback(
    async (payload: {
      fallbackSpeakerId: PartnerId;
      text?: string;
      audio?: { data: string; mimeType: string };
    }) => {
      const requestSeq = ++evalSeqRef.current;
      const controller = new AbortController();
      abortControllersRef.current.add(controller);
      inFlightCountRef.current += 1;
      setIsEvaluating(true);
      setApiError(null);

      const hasAudio = Boolean(payload.audio?.data);
      const hasBothSamples = Boolean(partnerAVoiceSample && partnerBVoiceSample);

      try {
        const recentContext = turnsRef.current.slice(-4).map((t) => ({
          speakerName: t.activeSpeakerId === 'partner_a' ? partnerAName : partnerBName,
          role: 'speaker' as const,
          zone: t.overallZone,
          headline: t.partnerSnapshots[t.activeSpeakerId].headline,
          horseman: t.speakerHorseman,
          repairDetected: t.speakerRepairAttempt,
          excerpt: t.excerpt,
        }));

        const sendEvaluate = async (
          allowExpiredRetry: boolean
        ): Promise<{
          turn: EvaluationTurn | null;
          skippedReason?: string;
        }> => {
          let voiceProfileId: string | undefined;
          let voiceSamples:
            | {
                partner_a: typeof partnerAVoiceSample;
                partner_b: typeof partnerBVoiceSample;
              }
            | undefined;

          if (hasAudio && hasBothSamples) {
            const cachedId = await ensureVoiceProfile();
            if (cachedId) {
              voiceProfileId = cachedId;
            } else {
              voiceSamples = {
                partner_a: partnerAVoiceSample,
                partner_b: partnerBVoiceSample,
              };
            }
          }

          const res = await fetch('/api/evaluate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              partnerAName,
              partnerBName,
              fallbackSpeakerId: payload.fallbackSpeakerId,
              topic: activeTopic,
              activeCardPrompt,
              text: payload.text,
              audio: payload.audio,
              ...(voiceProfileId ? { voiceProfileId } : {}),
              ...(voiceSamples ? { voiceSamples } : {}),
              recentContext,
            }),
          });

          interface EvaluateResponsePayload {
            turn?: EvaluationTurn | null;
            skippedReason?: string;
            error?: string;
            code?: string;
          }

          const rawText = await res.text();
          let json: EvaluateResponsePayload | null = null;
          try {
            json = rawText ? (JSON.parse(rawText) as EvaluateResponsePayload) : null;
          } catch {
            json = null;
          }

          if (
            res.status === 410 &&
            json?.code === 'VOICE_PROFILE_EXPIRED' &&
            allowExpiredRetry &&
            hasAudio &&
            hasBothSamples
          ) {
            voiceProfileIdRef.current = null;
            return sendEvaluate(false);
          }

          if (!res.ok) {
            throw new Error(json?.error || `Evaluation failed (${res.status}).`);
          }

          if (json?.turn === null) {
            return { turn: null, skippedReason: json.skippedReason };
          }

          if (!json?.turn) {
            throw new Error(json?.error || 'Evaluation response was empty.');
          }

          return { turn: json.turn };
        };

        const outcome = await sendEvaluate(true);
        if (!outcome.turn) {
          return;
        }

        const turn = outcome.turn;
        setTurns((prev) => [...prev, turn]);

        if (requestSeq === evalSeqRef.current) {
          setSnapshots(turn.partnerSnapshots);
          setActiveSpeakerId(turn.activeSpeakerId);
          if (turn.excerpt) {
            setLastExcerpts((prev) => ({
              ...prev,
              [turn.activeSpeakerId]: turn.excerpt,
            }));
          }
          if (turn.suggestBreak) {
            setSuggestBreakBanner(true);
          } else if (turn.overallZone === 'green') {
            setSuggestBreakBanner(false);
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setApiError(
          err instanceof Error
            ? err.message
            : 'Unable to check this conversation moment right now.'
        );
      } finally {
        abortControllersRef.current.delete(controller);
        inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1);
        if (inFlightCountRef.current === 0) {
          setIsEvaluating(false);
        }
      }
    },
    [
      partnerAName,
      partnerBName,
      partnerAVoiceSample,
      partnerBVoiceSample,
      activeTopic,
      activeCardPrompt,
      ensureVoiceProfile,
    ]
  );

  const recordNextChunk = useCallback(() => {
    if (!micActiveRef.current || !streamRef.current) return;
    const stream = streamRef.current;
    const preferredMime = pickSupportedAudioMimeType();
    const chunks: BlobPart[] = [];

    chunkStartedAtRef.current = performance.now();
    speechDetectedRef.current = false;
    speechDurationMsRef.current = 0;
    lastSpeechAtRef.current = 0;

    let recorder: MediaRecorder;
    try {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime, audioBitsPerSecond: SPEECH_AUDIO_BITRATE })
        : new MediaRecorder(stream);
    } catch {
      setApiError('Unable to record audio in this browser.');
      stopMic();
      return;
    }

    recorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      const hadValidSpeech = speechDetectedRef.current;
      const recordedChunks = chunks.slice();
      if (recorderRef.current === recorder) {
        recorderRef.current = null;
      }
      if (!micActiveRef.current) {
        return;
      }

      // Immediately resume recording with 0ms gap so no words are lost between phrases
      recordNextChunk();

      if (hadValidSpeech && recordedChunks.length > 0) {
        const finalMime = (preferredMime || 'audio/webm').split(';')[0];
        const blob = new Blob(recordedChunks, { type: finalMime });
        if (blob.size > 1000) {
          void blobToBase64(blob)
            .then((data) => {
              if (micActiveRef.current) {
                void evaluatePayload({
                  fallbackSpeakerId: activeSpeakerRef.current,
                  audio: { data, mimeType: finalMime },
                });
              }
            })
            .catch(() => {
              setApiError('Could not encode audio segment.');
            });
        }
      }
    };

    recorder.start();
  }, [evaluatePayload, stopMic]);

  const startMic = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setApiError('Microphone is unavailable here. Use Check Text or Practice turns below.');
      return;
    }
    setApiError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: SPEECH_AUDIO_CONSTRAINTS });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      analyserRef.current = analyser;

      if (partnerAVoiceSample && partnerBVoiceSample) {
        void ensureVoiceProfile();
      }

      const dataArr = new Uint8Array(analyser.fftSize);
      lastMeterUpdateRef.current = 0;
      lastTickAtRef.current = performance.now();
      noiseFloorRef.current = 0.01;

      const tickMeter = (now: number) => {
        if (!micActiveRef.current || !analyserRef.current) return;
        const deltaMs = Math.min(250, Math.max(0, now - lastTickAtRef.current));
        lastTickAtRef.current = now;

        analyserRef.current.getByteTimeDomainData(dataArr);
        let sumSq = 0;
        for (let i = 0; i < dataArr.length; i += 1) {
          const norm = (dataArr[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / dataArr.length);
        const speechThreshold = Math.max(0.015, noiseFloorRef.current * 2.2);

        if (rms >= speechThreshold) {
          speechDurationMsRef.current += deltaMs;
          lastSpeechAtRef.current = now;
          if (speechDurationMsRef.current >= MIN_ACTIVE_SPEECH_MS) {
            speechDetectedRef.current = true;
          }
        } else {
          const nextFloor = noiseFloorRef.current * 0.97 + rms * 0.03;
          noiseFloorRef.current = Math.max(0.008, Math.min(0.032, nextFloor));
        }

        const rec = recorderRef.current;
        if (rec && rec.state === 'recording') {
          const elapsed = now - chunkStartedAtRef.current;
          const phraseFinished =
            speechDetectedRef.current &&
            elapsed >= MIN_SPEECH_CHUNK_MS &&
            now - lastSpeechAtRef.current >= SILENCE_HANGOVER_MS;
          const hitMaxDuration = elapsed >= MAX_CHUNK_MS;
          const idleRecycle = !speechDetectedRef.current && elapsed >= IDLE_RECYCLE_MS;

          if (phraseFinished || hitMaxDuration || idleRecycle) {
            rec.stop();
          }
        }

        if (now - lastMeterUpdateRef.current >= METER_UPDATE_INTERVAL_MS) {
          lastMeterUpdateRef.current = now;
          setMicLevel(Math.min(1, rms * 5));
        }
        meterFrameRef.current = window.requestAnimationFrame(tickMeter);
      };

      micActiveRef.current = true;
      setMicActive(true);
      recordNextChunk();
      meterFrameRef.current = window.requestAnimationFrame(tickMeter);
    } catch {
      setApiError('Microphone permission was denied. You can still use Check Text turns.');
      stopMic();
    }
  }, [ensureVoiceProfile, partnerAVoiceSample, partnerBVoiceSample, recordNextChunk, stopMic]);

  const handleToggleMic = () => {
    if (micActive) {
      stopMic();
    } else {
      void startMic();
    }
  };

  const selectSpeaker = (nextSpeaker: PartnerId) => {
    setActiveSpeakerId(nextSpeaker);
    if (turnsRef.current.length === 0) {
      setSnapshots({
        partner_a: createInitialSnapshot(nextSpeaker === 'partner_a' ? 'speaker' : 'listener'),
        partner_b: createInitialSnapshot(nextSpeaker === 'partner_b' ? 'speaker' : 'listener'),
      });
    }
  };

  const handleSwapRoles = () => {
    selectSpeaker(activeSpeakerId === 'partner_a' ? 'partner_b' : 'partner_a');
  };

  const handleTriggerBreak = () => {
    stopMic();
    abortInFlightEvaluations();
    const target = new Date(Date.now() + BREAK_SECONDS * 1000);
    setReturnTimeLabel(
      target.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    );
    setBreakRemainingSec(BREAK_SECONDS);
    setBreaksTaken((prev) => prev + 1);
    setSuggestBreakBanner(false);
    setBreakActive(true);
  };

  const handleSubmitText = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed) return;
    setDraftText('');
    setDrawerOpen('none');
    await evaluatePayload({
      fallbackSpeakerId: textSpeakerId,
      text: trimmed,
    });
  };

  const handleRunScenario = async (speaker: PartnerId, text: string) => {
    setDrawerOpen('none');
    setTextSpeakerId(speaker);
    await evaluatePayload({
      fallbackSpeakerId: speaker,
      text,
    });
  };

  const handleSendRepairPhrase = async (phrase: string) => {
    setDrawerOpen('none');
    await evaluatePayload({
      fallbackSpeakerId: repairTargetPartner,
      text: phrase,
    });
  };

  const handleEnd = () => {
    stopMic();
    abortInFlightEvaluations();
    const summary = summarizeSession({
      id: `session_${Date.now()}`,
      startedAt,
      endedAt: Date.now(),
      topic: activeTopic,
      partnerAName: partnerA.name,
      partnerBName: partnerB.name,
      turns,
      breaksTaken,
    });
    onEndSession(summary);
  };

  const partnerARole = activeSpeakerId === 'partner_a' ? 'speaker' : 'listener';
  const partnerBRole = activeSpeakerId === 'partner_b' ? 'speaker' : 'listener';
  const isAcross = orientation === 'across';
  const hasVoiceSamples = Boolean(partnerA.voiceSample && partnerB.voiceSample);

  const controlsBar = (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <button
        type="button"
        onClick={handleToggleMic}
        aria-label={micActive ? 'Stop listening' : 'Start listening'}
        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
          micActive
            ? 'bg-[#8ee0b7] text-[#10261d] hover:bg-[#a6e9c8]'
            : 'bg-white/12 text-white hover:bg-white/20'
        }`}
      >
        {micActive ? (
          <MicOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{micActive ? 'Listening' : 'Listen'}</span>
      </button>

      <button
        type="button"
        onClick={handleSwapRoles}
        aria-label="Swap speaker and listener roles"
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <ArrowLeftRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Swap</span>
      </button>

      <button
        type="button"
        onClick={() => onChangeOrientation(isAcross ? 'upright' : 'across')}
        aria-label={
          isAcross
            ? 'Switch to side-by-side upright view'
            : 'Switch to face-to-face flipped view'
        }
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <FlipVertical2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">{isAcross ? 'Upright' : 'Face-to-face'}</span>
      </button>

      <button
        type="button"
        onClick={() => setDrawerOpen('cards')}
        aria-label="Open Gottman card deck"
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:px-3"
      >
        <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Cards</span>
      </button>

      <button
        type="button"
        onClick={() => setDrawerOpen('text')}
        aria-label="Check spoken text or practice"
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:px-3"
      >
        <MessageSquareText className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Check text</span>
      </button>

      <button
        type="button"
        onClick={handleEnd}
        aria-label="End conversation"
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/25 px-2.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/15 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:px-3"
      >
        <Square className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden min-[400px]:inline">End</span>
      </button>
    </div>
  );

  const metaStrip = (
    <div className="flex min-w-0 items-center gap-2.5 text-xs text-white/75">
      <span className="font-mono tabular-nums text-white/90">{formatDuration(elapsedSec)}</span>
      <span aria-hidden="true" className="hidden text-white/30 sm:inline">
        ·
      </span>
      <button
        type="button"
        onClick={() => setDrawerOpen('cards')}
        title={activeCard ? activeCard.prompt : activeTopic}
        className="hidden truncate text-left transition-colors hover:text-white sm:inline"
      >
        {activeTopic}
      </button>
      {micActive && (
        <div aria-label="Microphone level" className="flex h-3 w-12 items-end gap-0.5 overflow-hidden">
          {[0.35, 0.7, 1, 0.65].map((mult, idx) => (
            <span
              key={idx}
              className="w-2 rounded-sm bg-[#8ee0b7] transition-all duration-100"
              style={{ height: `${Math.max(18, Math.round(micLevel * mult * 100))}%` }}
            />
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div
      data-testid="tabletop-session"
      data-orientation={orientation}
      className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#101614]"
    >
      <div
        className={`flex flex-1 flex-col overflow-hidden ${
          !isAcross ? 'lg:grid lg:grid-cols-2 lg:grid-rows-1' : ''
        }`}
      >
        <div className="min-h-0 flex-1">
          <PartnerHalf
            partnerId="partner_a"
            name={partnerA.name}
            role={partnerARole}
            snapshot={snapshots.partner_a}
            flipped={isAcross}
            isEvaluating={isEvaluating}
            hasVoiceSample={hasVoiceSamples}
            lastExcerpt={lastExcerpts.partner_a}
            showExcerpt={Boolean(lastExcerpts.partner_a)}
            onClaimSpeaker={() => selectSpeaker('partner_a')}
            onOpenRepair={() => {
              setRepairTargetPartner('partner_a');
              setDrawerOpen('repair');
            }}
            onTriggerBreak={handleTriggerBreak}
            compact={isAcross}
          />
        </div>

        {isAcross && (
          <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-y border-white/15 bg-[#101614] px-3 py-2 text-white sm:px-6">
            {metaStrip}
            {controlsBar}
          </div>
        )}

        <div
          className={`min-h-0 flex-1 ${
            !isAcross ? 'border-t border-white/15 lg:border-l lg:border-t-0' : ''
          }`}
        >
          <PartnerHalf
            partnerId="partner_b"
            name={partnerB.name}
            role={partnerBRole}
            snapshot={snapshots.partner_b}
            flipped={false}
            isEvaluating={isEvaluating}
            hasVoiceSample={hasVoiceSamples}
            lastExcerpt={lastExcerpts.partner_b}
            showExcerpt={Boolean(lastExcerpts.partner_b)}
            onClaimSpeaker={() => selectSpeaker('partner_b')}
            onOpenRepair={() => {
              setRepairTargetPartner('partner_b');
              setDrawerOpen('repair');
            }}
            onTriggerBreak={handleTriggerBreak}
            compact={isAcross}
          />
        </div>
      </div>

      {!isAcross && (
        <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-t border-white/15 bg-[#101614] px-4 py-2.5 text-white sm:px-6">
          {metaStrip}
          {controlsBar}
        </div>
      )}

      {suggestBreakBanner && !breakActive && (
        <div
          role="status"
          className="fixed left-1/2 top-4 z-30 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-[#ffb6ae]/40 bg-[#40110f]/95 px-4 py-3 text-xs text-white shadow-xl backdrop-blur-sm"
        >
          <span>Escalation is high. Consider a 20-minute calming break.</span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleTriggerBreak}
              className="rounded-md bg-[#ffb6ae] px-3 py-1.5 font-semibold text-[#3c0f0d] whitespace-nowrap"
            >
              Take break
            </button>
            <button
              type="button"
              onClick={() => setSuggestBreakBanner(false)}
              aria-label="Dismiss break suggestion"
              className="p-1 text-white/70 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {apiError && (
        <div
          role="alert"
          className="fixed bottom-16 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-start justify-between gap-3 rounded-xl border border-[#ffb6ae]/45 bg-[#2a1211] px-4 py-3 text-xs text-[#ffd7d2] shadow-xl"
        >
          <span className="leading-relaxed">{apiError}</span>
          <button
            type="button"
            onClick={() => setApiError(null)}
            aria-label="Dismiss error"
            className="shrink-0 p-1 text-white/70 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {drawerOpen === 'text' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Check spoken text or practice scenarios"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen('none');
          }}
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="w-full max-w-xl rounded-t-2xl bg-[#f4f5f2] p-6 text-[#171b18] shadow-2xl sm:rounded-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#171b18]/10 pb-4">
              <div>
                <h2 className="font-serif text-2xl font-medium">Check a conversation turn</h2>
                <p className="mt-0.5 text-xs text-[#535c55]">
                  Type what was said or try a Fight Right example to see both views respond.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen('none')}
                aria-label="Close check text drawer"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#535c55] hover:bg-[#ebede8] hover:text-[#171b18]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmitText} className="mt-5 space-y-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[#535c55]">Spoken by</span>
                <div className="inline-flex rounded-lg bg-[#ebede8] p-1">
                  <button
                    type="button"
                    onClick={() => setTextSpeakerId('partner_a')}
                    className={`min-h-[36px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                      textSpeakerId === 'partner_a'
                        ? 'bg-white text-[#171b18] shadow-sm'
                        : 'text-[#535c55]'
                    }`}
                  >
                    {partnerA.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextSpeakerId('partner_b')}
                    className={`min-h-[36px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                      textSpeakerId === 'partner_b'
                        ? 'bg-white text-[#171b18] shadow-sm'
                        : 'text-[#535c55]'
                    }`}
                  >
                    {partnerB.name}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="turn-text-input" className="sr-only">
                  What was just said
                </label>
                <textarea
                  id="turn-text-input"
                  rows={3}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder="Write or paste what was just said…"
                  className="w-full rounded-xl border border-[#171b18]/15 bg-white px-4 py-3 text-sm text-[#171b18] placeholder:text-[#7c857e] focus:border-[#1c5e44] focus:outline-none focus:ring-2 focus:ring-[#1c5e44]/20"
                />
              </div>

              <button
                type="submit"
                disabled={!draftText.trim() || isEvaluating}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#1c5e44] px-5 text-sm font-medium text-white transition-colors hover:bg-[#154533] disabled:opacity-50"
              >
                {isEvaluating ? 'Checking…' : 'Evaluate turn'}
              </button>
            </form>

            <div className="mt-6 border-t border-[#171b18]/10 pt-5">
              <p className="text-xs font-medium text-[#535c55]">Try a Fight Right example</p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PRACTICE_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    disabled={isEvaluating}
                    onClick={() => void handleRunScenario(sc.speaker, sc.text)}
                    className="flex flex-col items-start rounded-xl bg-white p-3 text-left transition-colors hover:bg-[#ebede8] disabled:opacity-50"
                  >
                    <span className="text-xs font-semibold text-[#171b18]">{sc.label}</span>
                    <span className="mt-1 line-clamp-2 text-xs text-[#535c55]">“{sc.text}”</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {drawerOpen === 'repair' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Offer a repair attempt"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen('none');
          }}
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="max-h-[82vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-[#f4f5f2] p-6 text-[#171b18] shadow-2xl sm:rounded-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#171b18]/10 pb-4">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-medium text-[#1c5e44]">
                  <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Repair from{' '}
                    {repairTargetPartner === 'partner_a' ? partnerA.name : partnerB.name}
                  </span>
                </p>
                <h2 className="mt-1 font-serif text-2xl font-medium">Offer an olive branch</h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen('none')}
                aria-label="Close repair drawer"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#535c55] hover:bg-[#ebede8]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {REPAIR_PHRASES.map((group) => (
                <div key={group.category} className="space-y-2">
                  <h3 className="text-xs font-medium text-[#535c55]">{group.category}</h3>
                  <div className="flex flex-col gap-2">
                    {group.phrases.map((phrase) => (
                      <button
                        key={phrase}
                        type="button"
                        disabled={isEvaluating}
                        onClick={() => void handleSendRepairPhrase(phrase)}
                        className="min-h-[44px] rounded-xl bg-white px-4 py-3 text-left text-sm text-[#171b18] transition-colors hover:bg-[#1c5e44] hover:text-white disabled:opacity-50"
                      >
                        “{phrase}”
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {drawerOpen === 'cards' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Gottman conversation card deck"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen('none');
          }}
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-[#f4f5f2] p-5 text-[#171b18] shadow-2xl sm:rounded-2xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-4 border-b border-[#171b18]/10 pb-3.5">
              <div>
                <h2 className="font-serif text-2xl font-medium">Card Deck</h2>
                <p className="mt-0.5 text-xs text-[#535c55]">
                  Pull a conversation starter anytime or set it as your active session topic.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen('none')}
                aria-label="Close card deck"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#535c55] hover:bg-[#ebede8] hover:text-[#171b18]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <CardDeckExperience
              mode="drawer"
              initialCardId={activeCard?.id ?? null}
              defaultMirror={isAcross}
              primaryActionLabel="Use as topic"
              onSelectCard={(card) => {
                setActiveCard(card);
                setActiveTopic(buildCardTopicLabel(card));
                setDrawerOpen('none');
              }}
            />
          </div>
        </div>
      )}

      {drawerOpen === 'cards' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Gottman conversation card deck"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen('none');
          }}
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-[#f4f5f2] p-5 text-[#171b18] shadow-2xl sm:rounded-2xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-4 border-b border-[#171b18]/10 pb-3.5">
              <div>
                <h2 className="font-serif text-2xl font-medium">Card Deck</h2>
                <p className="mt-0.5 text-xs text-[#535c55]">
                  Pull a conversation starter anytime or set it as your active session topic.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen('none')}
                aria-label="Close card deck"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#535c55] hover:bg-[#ebede8] hover:text-[#171b18]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <CardDeckExperience
              mode="drawer"
              initialCardId={activeCard?.id ?? null}
              defaultMirror={isAcross}
              primaryActionLabel="Use as topic"
              onSelectCard={(card) => {
                setActiveCard(card);
                setActiveTopic(buildCardTopicLabel(card));
                setDrawerOpen('none');
              }}
            />
          </div>
        </div>
      )}

      {breakActive && (
        <BreakOverlay
          remainingSec={breakRemainingSec}
          returnTimeLabel={returnTimeLabel}
          flippedTop={isAcross}
          onResume={() => setBreakActive(false)}
        />
      )}
    </div>
  );
}
