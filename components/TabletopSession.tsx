'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  FlipVertical2,
  HeartHandshake,
  MessageSquareText,
  Mic,
  MicOff,
  Square,
  X,
} from 'lucide-react';
import { blobToBase64, pickSupportedAudioMimeType } from '@/lib/audio';
import { PRACTICE_SCENARIOS, REPAIR_PHRASES } from '@/lib/fight-right-guide';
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
} from '@/lib/gottman';
import BreakOverlay from './BreakOverlay';
import PartnerHalf from './PartnerHalf';

interface TabletopSessionProps {
  partnerA: PartnerProfile;
  partnerB: PartnerProfile;
  topic: string;
  orientation: OrientationMode;
  onChangeOrientation: (next: OrientationMode) => void;
  onEndSession: (summary: SessionSummary) => void;
}

const CHUNK_DURATION_MS = 5500;
const MIN_VOICE_RMS = 0.014;
const BREAK_SECONDS = 20 * 60;

export default function TabletopSession({
  partnerA,
  partnerB,
  topic,
  orientation,
  onChangeOrientation,
  onEndSession,
}: TabletopSessionProps) {
  const [startedAt] = useState<number>(() => Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);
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
  const [drawerOpen, setDrawerOpen] = useState<'none' | 'text' | 'repair'>('none');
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
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const meterFrameRef = useRef<number | null>(null);
  const peakRmsRef = useRef(0);
  const loopTimerRef = useRef<number | null>(null);
  const activeSpeakerRef = useRef<PartnerId>(activeSpeakerId);
  const turnsRef = useRef<EvaluationTurn[]>(turns);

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

  const stopMic = useCallback(() => {
    micActiveRef.current = false;
    setMicActive(false);
    setMicLevel(0);
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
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
    return () => stopMic();
  }, [stopMic]);

  const evaluatePayload = useCallback(
    async (payload: {
      fallbackSpeakerId: PartnerId;
      text?: string;
      audio?: { data: string; mimeType: string };
    }) => {
      setIsEvaluating(true);
      setApiError(null);
      try {
        const recentContext = turnsRef.current.slice(-4).map((t) => ({
          speakerName: t.activeSpeakerId === 'partner_a' ? partnerA.name : partnerB.name,
          role: 'speaker' as const,
          zone: t.overallZone,
          headline: t.partnerSnapshots[t.activeSpeakerId].headline,
          excerpt: t.excerpt,
        }));

        const res = await fetch('/api/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            partnerAName: partnerA.name,
            partnerBName: partnerB.name,
            fallbackSpeakerId: payload.fallbackSpeakerId,
            topic,
            text: payload.text,
            audio: payload.audio,
            voiceSamples: {
              partner_a: partnerA.voiceSample ?? null,
              partner_b: partnerB.voiceSample ?? null,
            },
            recentContext,
          }),
        });

        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || `Evaluation failed (${res.status}).`);
        }

        const turn = json.turn as EvaluationTurn;
        setTurns((prev) => [...prev, turn]);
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
      } catch (err) {
        setApiError(
          err instanceof Error
            ? err.message
            : 'Unable to check this conversation moment right now.'
        );
      } finally {
        setIsEvaluating(false);
      }
    },
    [partnerA, partnerB, topic]
  );

  const recordNextChunk = useCallback(() => {
    if (!micActiveRef.current || !streamRef.current) return;
    const stream = streamRef.current;
    const preferredMime = pickSupportedAudioMimeType();
    const chunks: BlobPart[] = [];
    peakRmsRef.current = 0;

    let recorder: MediaRecorder;
    try {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream);
    } catch {
      setApiError('Unable to record audio in this browser.');
      stopMic();
      return;
    }

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onstop = async () => {
      if (chunks.length > 0 && peakRmsRef.current >= MIN_VOICE_RMS) {
        try {
          const finalMime = (preferredMime || 'audio/webm').split(';')[0];
          const blob = new Blob(chunks, { type: finalMime });
          if (blob.size > 1200) {
            const data = await blobToBase64(blob);
            void evaluatePayload({
              fallbackSpeakerId: activeSpeakerRef.current,
              audio: { data, mimeType: finalMime },
            });
          }
        } catch {
          setApiError('Could not encode audio segment.');
        }
      }

      if (micActiveRef.current) {
        loopTimerRef.current = window.setTimeout(() => {
          recordNextChunk();
        }, 250);
      }
    };

    recorder.start();
    loopTimerRef.current = window.setTimeout(() => {
      if (recorder.state === 'recording') {
        recorder.stop();
      }
    }, CHUNK_DURATION_MS);
  }, [evaluatePayload, stopMic]);

  const startMic = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setApiError('Microphone is unavailable here. Use Check Text or Practice turns below.');
      return;
    }
    setApiError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArr = new Uint8Array(analyser.fftSize);
      const tickMeter = () => {
        if (!micActiveRef.current || !analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(dataArr);
        let sumSq = 0;
        for (let i = 0; i < dataArr.length; i += 1) {
          const norm = (dataArr[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / dataArr.length);
        if (rms > peakRmsRef.current) {
          peakRmsRef.current = rms;
        }
        setMicLevel(Math.min(1, rms * 5));
        meterFrameRef.current = window.requestAnimationFrame(tickMeter);
      };

      micActiveRef.current = true;
      setMicActive(true);
      meterFrameRef.current = window.requestAnimationFrame(tickMeter);
      recordNextChunk();
    } catch {
      setApiError('Microphone permission was denied. You can still use Check Text turns.');
      stopMic();
    }
  }, [recordNextChunk, stopMic]);

  const handleToggleMic = () => {
    if (micActive) {
      stopMic();
    } else {
      void startMic();
    }
  };

  const handleSwapRoles = () => {
    setActiveSpeakerId((prev) => (prev === 'partner_a' ? 'partner_b' : 'partner_a'));
  };

  const handleTriggerBreak = () => {
    stopMic();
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
    const summary = summarizeSession({
      id: `session_${Date.now()}`,
      startedAt,
      endedAt: Date.now(),
      topic,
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

  return (
    <div
      data-testid="tabletop-session"
      data-orientation={orientation}
      className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#101614]"
    >
      {/* Top + Center + Bottom Tabletop Layout */}
      <div
        className={`flex flex-1 flex-col overflow-hidden ${
          !isAcross ? 'lg:grid lg:grid-cols-2 lg:grid-rows-1' : ''
        }`}
      >
        {/* Partner A Half (flipped 180deg in face-to-face mode!) */}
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
            onClaimSpeaker={() => setActiveSpeakerId('partner_a')}
            onOpenRepair={() => {
              setRepairTargetPartner('partner_a');
              setDrawerOpen('repair');
            }}
            onTriggerBreak={handleTriggerBreak}
            compact={isAcross}
          />
        </div>

        {/* Center Bridge Bar (rendered inline between halves in Across mode; anchored bottom in Upright desktop mode) */}
        {isAcross && (
          <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-y border-white/15 bg-[#101614] px-3 py-2 text-white sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5 text-xs text-white/75">
              <span className="font-mono tabular-nums text-white/90">
                {formatDuration(elapsedSec)}
              </span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="hidden truncate sm:inline">{topic}</span>
              {micActive && (
                <div
                  aria-label="Microphone level"
                  className="flex h-3 w-12 items-end gap-0.5 overflow-hidden"
                >
                  {[0.35, 0.7, 1, 0.65].map((mult, idx) => (
                    <span
                      key={idx}
                      className="w-2 rounded-sm bg-[#8ee0b7] transition-all duration-100"
                      style={{
                        height: `${Math.max(18, Math.round(micLevel * mult * 100))}%`,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>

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
                onClick={() => onChangeOrientation('upright')}
                aria-label="Switch to side-by-side upright view"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <FlipVertical2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Upright</span>
              </button>

              <button
                type="button"
                onClick={() => setDrawerOpen('text')}
                aria-label="Check spoken text or practice"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <MessageSquareText className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Check text</span>
              </button>

              <button
                type="button"
                onClick={handleEnd}
                aria-label="End conversation"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/25 px-3 text-xs font-medium text-white/90 transition-colors hover:bg-white/15 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Square className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>End</span>
              </button>
            </div>
          </div>
        )}

        {/* Partner B Half (upright) */}
        <div
          className={`min-h-0 flex-1 ${
            !isAcross ? 'lg:border-l lg:border-white/15 border-t border-white/15 lg:border-t-0' : ''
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
            onClaimSpeaker={() => setActiveSpeakerId('partner_b')}
            onOpenRepair={() => {
              setRepairTargetPartner('partner_b');
              setDrawerOpen('repair');
            }}
            onTriggerBreak={handleTriggerBreak}
            compact={isAcross}
          />
        </div>
      </div>

      {/* Bottom control bar when in Upright / Side-by-Side mode */}
      {!isAcross && (
        <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-t border-white/15 bg-[#101614] px-4 py-2.5 text-white sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 text-xs text-white/75">
            <span className="font-mono tabular-nums text-white/90">
              {formatDuration(elapsedSec)}
            </span>
            <span aria-hidden="true" className="text-white/30">
              ·
            </span>
            <span className="truncate">{topic}</span>
            {micActive && (
              <div
                aria-label="Microphone level"
                className="flex h-3 w-12 items-end gap-0.5 overflow-hidden"
              >
                {[0.35, 0.7, 1, 0.65].map((mult, idx) => (
                  <span
                    key={idx}
                    className="w-2 rounded-sm bg-[#8ee0b7] transition-all duration-100"
                    style={{
                      height: `${Math.max(18, Math.round(micLevel * mult * 100))}%`,
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMic}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                micActive
                  ? 'bg-[#8ee0b7] text-[#10261d]'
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
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20 whitespace-nowrap shrink-0"
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Swap</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeOrientation('across')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20 whitespace-nowrap shrink-0"
            >
              <FlipVertical2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Face-to-face</span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen('text')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20 whitespace-nowrap shrink-0"
            >
              <MessageSquareText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Check text</span>
            </button>

            <button
              type="button"
              onClick={handleEnd}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/25 px-3 text-xs font-medium text-white/90 hover:bg-white/15 whitespace-nowrap shrink-0"
            >
              <Square className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>End</span>
            </button>
          </div>
        </div>
      )}

      {/* Flooding break suggestion toast */}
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

      {/* Real API Error notice */}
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

      {/* Check Text / Practice Drawer */}
      {drawerOpen === 'text' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Check spoken text or practice scenarios"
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
                    onClick={() => void handleRunScenario(sc.speaker, sc.text)}
                    className="flex flex-col items-start rounded-xl bg-white p-3 text-left transition-colors hover:bg-[#ebede8]"
                  >
                    <span className="text-xs font-semibold text-[#171b18]">{sc.label}</span>
                    <span className="mt-1 line-clamp-2 text-xs text-[#535c55]">
                      “{sc.text}”
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Repair Phrases Drawer */}
      {drawerOpen === 'repair' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Offer a repair attempt"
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
                        onClick={() => void handleSendRepairPhrase(phrase)}
                        className="min-h-[44px] rounded-xl bg-white px-4 py-3 text-left text-sm text-[#171b18] transition-colors hover:bg-[#1c5e44] hover:text-white"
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

      {/* 20-Minute Self-Soothing Break Overlay */}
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
