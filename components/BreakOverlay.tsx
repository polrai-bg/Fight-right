'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Play, Wind } from 'lucide-react';
import { formatDuration } from '@/lib/gottman';

interface BreakOverlayProps {
  remainingSec: number;
  returnTimeLabel: string;
  onResume: () => void;
  flippedTop: boolean;
}

const BREATH_PHASES = [
  { label: 'Inhale slowly', durationSec: 4, scale: 1.18 },
  { label: 'Hold gently', durationSec: 4, scale: 1.18 },
  { label: 'Exhale fully', durationSec: 4, scale: 0.9 },
  { label: 'Rest', durationSec: 4, scale: 0.9 },
];

export default function BreakOverlay({
  remainingSec,
  returnTimeLabel,
  onResume,
  flippedTop,
}: BreakOverlayProps) {
  const [phaseIdx, setPhaseIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPhaseIdx((prev) => (prev + 1) % BREATH_PHASES.length);
    }, 4000);
    return () => window.clearInterval(id);
  }, []);

  const phase = BREATH_PHASES[phaseIdx];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="20-minute self-soothing break"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#142621] text-white"
    >
      {/* Mirrored top strip for partner sitting across */}
      <div
        className={`flex flex-col items-center justify-center px-6 py-8 text-center ${
          flippedTop ? 'rotate-180' : ''
        }`}
      >
        <p className="text-xs font-medium tracking-wide text-[#9cd4be]">
          Gottman self-soothing break
        </p>
        <p className="mt-1 font-serif text-3xl font-medium tabular-nums sm:text-4xl">
          {formatDuration(remainingSec)}
        </p>
        <p className="mt-1 text-xs text-white/70">
          Reconnect together around {returnTimeLabel}
        </p>
      </div>

      {/* Central breathing guide */}
      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        <div className="relative flex h-44 w-44 items-center justify-center">
          <motion.div
            animate={{ scale: phase.scale, opacity: phase.scale > 1 ? 0.35 : 0.16 }}
            transition={{ duration: 3.8, ease: 'easeInOut' }}
            className="absolute inset-0 rounded-full bg-[#7fd4ab]"
          />
          <div className="relative flex h-32 w-32 flex-col items-center justify-center rounded-full border border-white/25 bg-[#1b352d]">
            <Wind className="h-5 w-5 text-[#9cd4be]" aria-hidden="true" />
            <span className="mt-2 text-xs font-medium text-white/90">{phase.label}</span>
          </div>
        </div>

        <div className="max-w-md space-y-2">
          <h2 className="font-serif text-2xl font-medium [text-wrap:balance] sm:text-3xl">
            Let both nervous systems cool down
          </h2>
          <p className="text-sm leading-relaxed text-white/75">
            Avoid rehearsing the argument. Walk, stretch, sip water, or breathe slowly until stress
            hormones settle—typically 20 minutes.
          </p>
        </div>
      </div>

      {/* Bottom upright countdown & resume */}
      <div className="flex flex-col items-center gap-4 border-t border-white/10 px-6 py-7 text-center">
        <div className="flex items-center gap-3 text-sm text-white/80">
          <span className="font-mono text-lg font-medium tabular-nums text-white">
            {formatDuration(remainingSec)}
          </span>
          <span aria-hidden="true" className="text-white/35">
            ·
          </span>
          <span>Return around {returnTimeLabel}</span>
        </div>

        <button
          type="button"
          onClick={onResume}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#e8f2ec] px-6 text-sm font-semibold text-[#132620] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Ready to reconnect</span>
        </button>
      </div>
    </div>
  );
}
