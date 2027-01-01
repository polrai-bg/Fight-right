import {
  AlertTriangle,
  CheckCircle2,
  HeartHandshake,
  Mic,
  OctagonAlert,
  Pause,
  Sparkles,
} from 'lucide-react';
import {
  ZONE_META,
  type HealthZone,
  type PartnerId,
  type PartnerRole,
  type PartnerSnapshot,
} from '../lib/gottman';

interface PartnerHalfProps {
  partnerId: PartnerId;
  name: string;
  role: PartnerRole;
  snapshot: PartnerSnapshot;
  flipped: boolean;
  isEvaluating: boolean;
  hasVoiceSample: boolean;
  lastExcerpt?: string;
  showExcerpt: boolean;
  onClaimSpeaker: () => void;
  onOpenRepair: () => void;
  onTriggerBreak: () => void;
  compact?: boolean;
}

const ZONE_CLASSES: Record<
  HealthZone,
  {
    bg: string;
    animClass: string;
    accentText: string;
    subtleSurface: string;
    border: string;
    buttonHover: string;
  }
> = {
  green: {
    bg: 'bg-[#154533]',
    animClass: '',
    accentText: 'text-[#8ee0b7]',
    subtleSurface: 'bg-white/[0.08]',
    border: 'border-white/15',
    buttonHover: 'hover:bg-white/15',
  },
  yellow: {
    bg: 'bg-[#6b4209]',
    animClass: 'zone-yellow-breath',
    accentText: 'text-[#ffd58a]',
    subtleSurface: 'bg-white/[0.1]',
    border: 'border-[#ffd58a]/35',
    buttonHover: 'hover:bg-white/20',
  },
  red: {
    bg: 'bg-[#691b18]',
    animClass: 'zone-red-flash',
    accentText: 'text-[#ffb6ae]',
    subtleSurface: 'bg-black/20',
    border: 'border-[#ffb6ae]/45',
    buttonHover: 'hover:bg-white/20',
  },
};

function ZoneIcon({ zone, className }: { zone: HealthZone; className?: string }) {
  if (zone === 'green') return <CheckCircle2 className={className} aria-hidden="true" />;
  if (zone === 'yellow') return <AlertTriangle className={className} aria-hidden="true" />;
  return <OctagonAlert className={className} aria-hidden="true" />;
}

export default function PartnerHalf({
  partnerId,
  name,
  role,
  snapshot,
  flipped,
  isEvaluating,
  hasVoiceSample,
  lastExcerpt,
  showExcerpt,
  onClaimSpeaker,
  onOpenRepair,
  onTriggerBreak,
  compact = false,
}: PartnerHalfProps) {
  const styles = ZONE_CLASSES[snapshot.zone];
  const meta = ZONE_META[snapshot.zone];

  return (
    <section
      data-testid={`partner-half-${partnerId}`}
      data-zone={snapshot.zone}
      data-flipped={flipped ? 'true' : 'false'}
      aria-label={`${name}, ${role}, status ${meta.label}`}
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden text-white transition-colors duration-500 ${styles.bg} ${styles.animClass}`}
    >
      <div
        className={`relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col justify-between px-4 py-3.5 sm:px-8 sm:py-6 transition-transform duration-300 ${
          flipped ? 'rotate-180' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2 text-sm text-white/90">
            <span className="truncate font-semibold tracking-tight">{name}</span>
            <span aria-hidden="true" className="text-white/40">
              ·
            </span>
            <span className="whitespace-nowrap shrink-0 font-medium text-white/80">
              {role === 'speaker' ? 'Speaker' : 'Listener'}
            </span>
            {hasVoiceSample && (
              <>
                <span aria-hidden="true" className="hidden sm:inline text-white/40">
                  ·
                </span>
                <span className="hidden sm:inline whitespace-nowrap shrink-0 text-xs text-white/65">
                  Voice matched
                </span>
              </>
            )}
          </div>

          <div
            className={`flex shrink-0 items-center gap-1.5 text-sm font-semibold ${styles.accentText}`}
          >
            {isEvaluating && (
              <span
                role="status"
                aria-live="polite"
                className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-white/75"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" aria-hidden="true" />
                <span className="hidden sm:inline">Checking…</span>
              </span>
            )}
            <ZoneIcon zone={snapshot.zone} className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">{meta.label}</span>
            <span aria-hidden="true" className="text-white/35">
              ·
            </span>
            <span className="font-mono text-xs tabular-nums text-white/85">
              {snapshot.healthIndex}
            </span>
          </div>
        </div>

        <div className={`my-auto flex flex-col ${compact ? 'gap-1.5 py-2' : 'gap-2.5 py-3'} max-w-2xl`}>
          {snapshot.horseman !== 'none' && (
            <p className={`text-xs font-medium tracking-wide ${styles.accentText}`}>
              Pattern spotted: {snapshot.horseman.charAt(0).toUpperCase() + snapshot.horseman.slice(1)}
              {snapshot.horsemanAntidote ? ` · Try ${snapshot.horsemanAntidote}` : ''}
            </p>
          )}
          {snapshot.repairDetected && snapshot.horseman === 'none' && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#b8f0d3]">
              <HeartHandshake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Repair attempt heard</span>
            </p>
          )}
          {snapshot.dreamDetected && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#ffe3a8]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Deeper dream or value surfaced</span>
            </p>
          )}

          <h2
            className={`font-serif font-medium leading-tight tracking-tight text-white [text-wrap:balance] ${
              compact ? 'text-2xl sm:text-3xl' : 'text-2xl sm:text-4xl'
            }`}
          >
            {snapshot.headline}
          </h2>

          <p className="max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
            {snapshot.cue}
          </p>

          {showExcerpt && lastExcerpt && (
            <p className="mt-0.5 line-clamp-2 text-xs italic text-white/65">
              “{lastExcerpt}”
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/80">
            {snapshot.checks.map((check) => {
              const pct = Math.round(check.probability * 100);
              const toneClass =
                check.status === 'green'
                  ? 'text-[#a3ebd0]'
                  : check.status === 'yellow'
                    ? 'text-[#ffe0a3]'
                    : 'text-[#ffc4bd]';
              return (
                <div key={check.id} className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="text-white/70">{check.label}</span>
                  <span className={`font-mono font-medium tabular-nums ${toneClass}`}>
                    {pct}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-nowrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onClaimSpeaker}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:gap-2 sm:px-3.5 ${
              role === 'speaker'
                ? 'border-white/50 bg-white/20 text-white'
                : `${styles.border} ${styles.subtleSurface} text-white/85 ${styles.buttonHover}`
            }`}
          >
            <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">{role === 'speaker' ? 'Speaking' : 'My turn'}</span>
            <span className="hidden sm:inline">
              {role === 'speaker' ? 'Speaking now' : 'I am speaking'}
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onOpenRepair}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium text-white/90 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:px-3 ${styles.border} ${styles.subtleSurface} ${styles.buttonHover}`}
            >
              <HeartHandshake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Repair</span>
            </button>

            <button
              type="button"
              onClick={onTriggerBreak}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium text-white/90 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:px-3 ${styles.border} ${styles.subtleSurface} ${styles.buttonHover}`}
            >
              <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">Break</span>
              <span className="hidden sm:inline">20-min break</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
