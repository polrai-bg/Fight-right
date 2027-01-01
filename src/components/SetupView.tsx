import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Mic } from 'lucide-react';
import heroImage from '../assets/images/tabletop_couple_calm.jpg';
import { recordShortClip } from '../lib/audio';
import { SUGGESTED_TOPICS } from '../lib/fight-right-guide';
import type { OrientationMode, PartnerId, VoiceSample } from '../lib/gottman';

interface SetupViewProps {
  partnerAName: string;
  partnerBName: string;
  startingSpeaker: PartnerId;
  topic: string;
  orientation: OrientationMode;
  voiceSampleA: VoiceSample | null;
  voiceSampleB: VoiceSample | null;
  onChangePartnerAName: (val: string) => void;
  onChangePartnerBName: (val: string) => void;
  onChangeStartingSpeaker: (val: PartnerId) => void;
  onChangeTopic: (val: string) => void;
  onChangeOrientation: (val: OrientationMode) => void;
  onSetVoiceSample: (partner: PartnerId, sample: VoiceSample | null) => void;
  onStart: () => void;
}

export default function SetupView({
  partnerAName,
  partnerBName,
  startingSpeaker,
  topic,
  orientation,
  voiceSampleA,
  voiceSampleB,
  onChangePartnerAName,
  onChangePartnerBName,
  onChangeStartingSpeaker,
  onChangeTopic,
  onChangeOrientation,
  onSetVoiceSample,
  onStart,
}: SetupViewProps) {
  const [recordingFor, setRecordingFor] = useState<PartnerId | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleCalibrate = async (partner: PartnerId) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setVoiceError(null);
    setRecordingFor(partner);
    try {
      const sample = await recordShortClip(3000, controller.signal);
      if (!controller.signal.aborted) {
        onSetVoiceSample(partner, sample);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setVoiceError(
        err instanceof Error
          ? err.message
          : 'Could not capture voice sample. You can still start without calibration.'
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setRecordingFor(null);
      }
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-6 sm:px-8 sm:py-8">
      <div className="grid items-stretch gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-10">
        <div className="flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <h1 className="font-serif text-[clamp(2rem,3.6vw,3.15rem)] font-medium leading-[1.08] tracking-tight text-[#171b18] [text-wrap:balance]">
              Put the phone between you and talk it through gently
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-[#535c55] sm:text-[15px]">
              A calm tabletop guide grounded in Gottman Institute principles and Fight Right. Each
              partner sees their own upright view—shifting from green to amber to red if tone,
              listening, or respect begins to drift.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onStart();
            }}
            className="space-y-4 rounded-2xl bg-white p-5 shadow-sm shadow-[#171b18]/[0.04] sm:p-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="partner-a-name"
                  className="block text-xs font-medium text-[#535c55]"
                >
                  Across the table (top half)
                </label>
                <input
                  id="partner-a-name"
                  type="text"
                  value={partnerAName}
                  onChange={(e) => onChangePartnerAName(e.target.value)}
                  placeholder="Partner A"
                  maxLength={32}
                  className="min-h-[44px] w-full rounded-lg border border-[#171b18]/15 bg-[#f9faf8] px-3.5 text-sm text-[#171b18] focus:border-[#1c5e44] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1c5e44]/20"
                />
                <button
                  type="button"
                  onClick={() => void handleCalibrate('partner_a')}
                  disabled={recordingFor !== null}
                  className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-[#1c5e44] hover:underline disabled:opacity-50"
                >
                  {recordingFor === 'partner_a' ? (
                    <>
                      <Mic className="h-3.5 w-3.5 shrink-0 animate-pulse" aria-hidden="true" />
                      <span>Recording 3s sample…</span>
                    </>
                  ) : voiceSampleA ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Voice matched · Re-record</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Match voice (optional, 3s)</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="partner-b-name"
                  className="block text-xs font-medium text-[#535c55]"
                >
                  Near side (bottom half)
                </label>
                <input
                  id="partner-b-name"
                  type="text"
                  value={partnerBName}
                  onChange={(e) => onChangePartnerBName(e.target.value)}
                  placeholder="Partner B"
                  maxLength={32}
                  className="min-h-[44px] w-full rounded-lg border border-[#171b18]/15 bg-[#f9faf8] px-3.5 text-sm text-[#171b18] focus:border-[#1c5e44] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1c5e44]/20"
                />
                <button
                  type="button"
                  onClick={() => void handleCalibrate('partner_b')}
                  disabled={recordingFor !== null}
                  className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-[#1c5e44] hover:underline disabled:opacity-50"
                >
                  {recordingFor === 'partner_b' ? (
                    <>
                      <Mic className="h-3.5 w-3.5 shrink-0 animate-pulse" aria-hidden="true" />
                      <span>Recording 3s sample…</span>
                    </>
                  ) : voiceSampleB ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Voice matched · Re-record</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Match voice (optional, 3s)</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {voiceError && (
              <p className="text-xs text-[#9f2f29]" role="alert">
                {voiceError}
              </p>
            )}

            <div className="space-y-2">
              <label htmlFor="session-topic" className="block text-xs font-medium text-[#535c55]">
                What one issue are you talking about?
              </label>
              <input
                id="session-topic"
                type="text"
                value={topic}
                onChange={(e) => onChangeTopic(e.target.value)}
                placeholder="e.g., Sharing weeknight chores"
                maxLength={80}
                className="min-h-[44px] w-full rounded-lg border border-[#171b18]/15 bg-[#f9faf8] px-3.5 text-sm text-[#171b18] focus:border-[#1c5e44] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1c5e44]/20"
              />
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 pt-0.5 text-xs">
                {SUGGESTED_TOPICS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => onChangeTopic(item)}
                    className={`transition-colors hover:text-[#1c5e44] ${
                      topic === item ? 'font-semibold text-[#1c5e44] underline' : 'text-[#535c55]'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 border-t border-[#171b18]/10 pt-5 sm:grid-cols-2">
              <div className="space-y-2">
                <span className="block text-xs font-medium text-[#535c55]">Starts as Speaker</span>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#ebede8] p-1">
                  <button
                    type="button"
                    onClick={() => onChangeStartingSpeaker('partner_a')}
                    className={`min-h-[40px] truncate rounded-md px-3 text-xs font-medium transition-colors ${
                      startingSpeaker === 'partner_a'
                        ? 'bg-white text-[#171b18] shadow-sm'
                        : 'text-[#535c55] hover:text-[#171b18]'
                    }`}
                  >
                    {partnerAName.trim() || 'Partner A'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeStartingSpeaker('partner_b')}
                    className={`min-h-[40px] truncate rounded-md px-3 text-xs font-medium transition-colors ${
                      startingSpeaker === 'partner_b'
                        ? 'bg-white text-[#171b18] shadow-sm'
                        : 'text-[#535c55] hover:text-[#171b18]'
                    }`}
                  >
                    {partnerBName.trim() || 'Partner B'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-[#535c55]">Screen layout</span>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#ebede8] p-1">
                  <button
                    type="button"
                    onClick={() => onChangeOrientation('across')}
                    className={`min-h-[40px] rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      orientation === 'across'
                        ? 'bg-white text-[#171b18] shadow-sm'
                        : 'text-[#535c55] hover:text-[#171b18]'
                    }`}
                  >
                    Face-to-face
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeOrientation('upright')}
                    className={`min-h-[40px] rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      orientation === 'upright'
                        ? 'bg-white text-[#171b18] shadow-sm'
                        : 'text-[#535c55] hover:text-[#171b18]'
                    }`}
                  >
                    Side-by-side
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#1c5e44] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#154533] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c5e44] focus-visible:ring-offset-2"
            >
              <span>Start conversation</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="flex flex-col justify-between gap-5">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#dfe3dc] lg:aspect-auto lg:min-h-[340px] lg:flex-1">
            <img
              src={heroImage}
              alt="Two matte sage ceramic mugs resting peacefully opposite each other across a linen and limestone table in morning light"
              className="h-full w-full object-cover object-center"
            />
          </div>

          <div className="grid grid-cols-3 gap-5 border-t border-[#171b18]/12 pt-5">
            <div className="space-y-1">
              <p className="font-serif text-lg font-medium text-[#154533]">Steady</p>
              <p className="text-xs leading-relaxed text-[#535c55]">
                Gentle tone, one topic, respectful and open listening.
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-serif text-lg font-medium text-[#8a550d]">Caution</p>
              <p className="text-xs leading-relaxed text-[#535c55]">
                Blame or defensiveness rising. Prompting an antidote.
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-serif text-lg font-medium text-[#8c231f]">Pause</p>
              <p className="text-xs leading-relaxed text-[#535c55]">
                Contempt or flooding detected. Repair or take 20 minutes.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
