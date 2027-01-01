import { ArrowRight, Trash2 } from 'lucide-react';
import { formatDuration, type SessionSummary } from '../lib/gottman';

interface SessionSummaryViewProps {
  latestSummary?: SessionSummary | null;
  history: SessionSummary[];
  onStartNew: () => void;
  onDeleteSession: (id: string) => void;
}

function ZoneBreakdownBar({
  name,
  counts,
}: {
  name: string;
  counts: { green: number; yellow: number; red: number };
}) {
  const total = counts.green + counts.yellow + counts.red;
  if (total === 0) {
    return (
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-[#535c55]">
          <span className="font-medium text-[#171b18]">{name}</span>
          <span>No check-ins recorded</span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-[#ebede8]" />
      </div>
    );
  }
  const gPct = Math.round((counts.green / total) * 100);
  const yPct = Math.round((counts.yellow / total) * 100);
  const rPct = Math.max(0, 100 - gPct - yPct);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-[#171b18]">{name}</span>
        <span className="font-mono tabular-nums text-[#535c55]">
          Steady {gPct}% · Caution {yPct}% · Pause {rPct}%
        </span>
      </div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#ebede8]">
        {gPct > 0 && <div className="h-full bg-[#1c5e44]" style={{ width: `${gPct}%` }} />}
        {yPct > 0 && <div className="h-full bg-[#c98722]" style={{ width: `${yPct}%` }} />}
        {rPct > 0 && <div className="h-full bg-[#a8322c]" style={{ width: `${rPct}%` }} />}
      </div>
    </div>
  );
}

export default function SessionSummaryView({
  latestSummary,
  history,
  onStartNew,
  onDeleteSession,
}: SessionSummaryViewProps) {
  const formatDate = (ts: number) =>
    new Date(ts).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  return (
    <div className="mx-auto w-full max-w-5xl space-y-12 px-5 py-10 sm:px-8 sm:py-14">
      {latestSummary && (
        <section
          aria-label="Latest conversation summary"
          className="rounded-2xl bg-white p-6 shadow-sm shadow-[#171b18]/[0.04] sm:p-9"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-[#171b18]/10 pb-6 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#1c5e44]">
                Conversation complete · {formatDuration(latestSummary.durationSec)}
              </p>
              <h1 className="font-serif text-3xl font-medium tracking-tight text-[#171b18]">
                {latestSummary.topic}
              </h1>
              <p className="text-sm text-[#535c55]">
                {latestSummary.partnerAName} &amp; {latestSummary.partnerBName} ·{' '}
                {latestSummary.totalTurns} check-ins
              </p>
            </div>
            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-lg bg-[#1c5e44] px-5 text-sm font-medium text-white transition-colors hover:bg-[#154533] whitespace-nowrap shrink-0 sm:self-auto"
            >
              <span>New conversation</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <ZoneBreakdownBar
              name={latestSummary.partnerAName}
              counts={latestSummary.partnerAZoneCounts}
            />
            <ZoneBreakdownBar
              name={latestSummary.partnerBName}
              counts={latestSummary.partnerBZoneCounts}
            />
          </div>

          <div className="mt-7 grid grid-cols-2 gap-6 border-t border-[#171b18]/10 pt-6 sm:grid-cols-4">
            <div>
              <p className="text-xs text-[#535c55]">Repairs offered</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#171b18]">
                {latestSummary.repairsOffered}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#535c55]">Core dreams surfaced</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#171b18]">
                {latestSummary.dreamsSpotted}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#535c55]">Breaks taken</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#171b18]">
                {latestSummary.breaksTaken}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#535c55]">Horsemen spotted</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#171b18]">
                {Object.values(latestSummary.horsemenCounts).reduce((a, b) => a + b, 0)}
              </p>
            </div>
          </div>

          <p className="mt-7 border-t border-[#171b18]/10 pt-5 text-sm leading-relaxed text-[#3d453f]">
            Closing prompt: each of you name one thing you appreciated about how your partner showed
            up during this conversation.
          </p>
        </section>
      )}

      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4 border-b border-[#171b18]/10 pb-4">
          <div>
            <h2 className="font-serif text-2xl font-medium text-[#171b18]">Saved history</h2>
            <p className="mt-1 text-sm text-[#535c55]">
              Stored privately on this device. Audio is never saved.
            </p>
          </div>
          {!latestSummary && (
            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#1c5e44] px-4 text-sm font-medium text-white transition-colors hover:bg-[#154533] whitespace-nowrap shrink-0"
            >
              <span>Start conversation</span>
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl bg-white px-6 py-12 text-center shadow-sm shadow-[#171b18]/[0.03]">
            <p className="font-serif text-xl text-[#171b18]">No conversations yet</p>
            <p className="mt-2 text-sm text-[#535c55]">
              When you finish a tabletop session, your balance, repairs, and patterns appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#171b18]/10 rounded-xl bg-white px-6 shadow-sm shadow-[#171b18]/[0.03]">
            {history.map((session) => {
              const hasTurns = session.totalTurns > 0;
              const avgGreen = hasTurns
                ? Math.round(
                    ((session.partnerAZoneCounts.green + session.partnerBZoneCounts.green) /
                      (session.totalTurns * 2)) *
                      100
                  )
                : 0;
              return (
                <div
                  key={session.id}
                  className="flex flex-col justify-between gap-3 py-5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <h3 className="truncate text-base font-semibold text-[#171b18]">
                      {session.topic}
                    </h3>
                    <p className="text-xs text-[#535c55]">
                      {session.partnerAName} &amp; {session.partnerBName} ·{' '}
                      {formatDate(session.startedAt)} · {formatDuration(session.durationSec)}
                    </p>
                  </div>

                  <div className="flex items-center gap-5">
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-[#3d453f]">
                      <span className={hasTurns ? 'text-[#1c5e44]' : 'text-[#535c55]'}>
                        {hasTurns ? `${avgGreen}% steady` : 'No check-ins'}
                      </span>
                      <span aria-hidden="true" className="text-[#171b18]/25">
                        ·
                      </span>
                      <span>{session.repairsOffered} repairs</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session.id)}
                      aria-label={`Delete session ${session.topic}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#535c55] transition-colors hover:bg-[#ebede8] hover:text-[#9f2f29]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
