import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  ATTUNE_STEPS,
  FOUR_HORSEMEN_GUIDE,
  GENTLE_STARTUP_EXAMPLES,
  REPAIR_PHRASES,
} from '../lib/fight-right-guide';

interface FightRightGuideProps {
  onStartConversation: () => void;
}

type GuideTab = 'rules' | 'horsemen' | 'repairs' | 'attune';

export default function FightRightGuide({ onStartConversation }: FightRightGuideProps) {
  const [tab, setTab] = useState<GuideTab>('rules');

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
      <div className="flex flex-col justify-between gap-6 border-b border-[#171b18]/10 pb-8 md:flex-row md:items-end">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-medium text-[#1c5e44]">
            Gottman Institute &amp; Fight Right principles
          </p>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-[#171b18] [text-wrap:balance] sm:text-4xl">
            How to turn conflict into understanding
          </h1>
          <p className="text-base leading-relaxed text-[#535c55]">
            Healthy couples still disagree. What keeps conversations safe is how they start, how
            they listen without defending, and how quickly they repair.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartConversation}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-lg bg-[#1c5e44] px-5 text-sm font-medium text-white transition-colors hover:bg-[#154533] whitespace-nowrap shrink-0 md:self-auto"
        >
          <span>Start conversation</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Fight Right guide sections"
        className="mt-8 inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#ebede8] p-1"
      >
        {(
          [
            { id: 'rules', label: 'Speaker & Listener' },
            { id: 'horsemen', label: 'Four Horsemen' },
            { id: 'repairs', label: 'Repair Phrases' },
            { id: 'attune', label: 'ATTUNE & Break' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            id={`guide-tab-${item.id}`}
            role="tab"
            type="button"
            aria-selected={tab === item.id}
            aria-controls={`guide-panel-${item.id}`}
            onClick={() => setTab(item.id)}
            className={`min-h-[40px] rounded-md px-4 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-white text-[#171b18] shadow-sm'
                : 'text-[#535c55] hover:text-[#171b18]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        id={`guide-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`guide-tab-${tab}`}
        className="mt-8"
      >
        {tab === 'rules' && (
          <div className="space-y-10">
            <div className="grid gap-8 md:grid-cols-2">
              <div className="space-y-4 border-t border-[#171b18]/12 pt-5">
                <h2 className="font-serif text-2xl font-medium text-[#171b18]">
                  01. The Speaker’s role
                </h2>
                <ul className="space-y-3 text-sm leading-relaxed text-[#3d453f]">
                  <li>Speak for yourself using “I” statements about your feelings and needs.</li>
                  <li>Focus on one specific situation at a time instead of stacking past grievances.</li>
                  <li>State a positive need—ask for what you do want, not only what to stop.</li>
                  <li>Avoid character attacks, sarcasm, or absolute labels like “always” and “never.”</li>
                </ul>
              </div>

              <div className="space-y-4 border-t border-[#171b18]/12 pt-5">
                <h2 className="font-serif text-2xl font-medium text-[#171b18]">
                  02. The Listener’s role
                </h2>
                <ul className="space-y-3 text-sm leading-relaxed text-[#3d453f]">
                  <li>Put fixing and defending on pause; your job right now is to understand.</li>
                  <li>Paraphrase what you heard in your own words before switching sides.</li>
                  <li>Validate their emotions even when your memory of the facts differs.</li>
                  <li>Ask “Did I get that right? Is there anything else?” before trading roles.</li>
                </ul>
              </div>
            </div>

            <div className="space-y-5 border-t border-[#171b18]/12 pt-7">
              <div>
                <h3 className="font-serif text-xl font-medium text-[#171b18]">
                  Gentle Start-Up rewrites
                </h3>
                <p className="mt-1 text-sm text-[#535c55]">
                  The first three minutes of a conversation strongly shape how it ends.
                </p>
              </div>
              <div className="divide-y divide-[#171b18]/10">
                {GENTLE_STARTUP_EXAMPLES.map((ex, i) => (
                  <div key={i} className="grid gap-4 py-5 md:grid-cols-2">
                    <div>
                      <p className="text-xs font-medium text-[#9f2f29]">Harsh start-up</p>
                      <p className="mt-1 text-sm leading-relaxed text-[#3d453f]">“{ex.harsh}”</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#1c5e44]">Gentle start-up</p>
                      <p className="mt-1 text-sm leading-relaxed text-[#171b18]">“{ex.gentle}”</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'horsemen' && (
          <div className="grid gap-6 md:grid-cols-2">
            {FOUR_HORSEMEN_GUIDE.map((item, idx) => (
              <div
                key={item.key}
                className="flex flex-col justify-between gap-4 rounded-xl bg-white p-6 shadow-sm shadow-[#171b18]/[0.03]"
              >
                <div className="space-y-2">
                  <p className="font-mono text-xs tabular-nums text-[#535c55]">
                    0{idx + 1} · Antidote: {item.antidote}
                  </p>
                  <h2 className="font-serif text-2xl font-medium text-[#171b18]">{item.name}</h2>
                  <p className="text-sm leading-relaxed text-[#535c55]">{item.signal}</p>
                </div>
                <p className="border-t border-[#171b18]/10 pt-4 text-sm leading-relaxed text-[#1c5e44]">
                  {item.howTo}
                </p>
              </div>
            ))}
          </div>
        )}

        {tab === 'repairs' && (
          <div className="grid gap-8 md:grid-cols-3">
            {REPAIR_PHRASES.map((group) => (
              <div key={group.category} className="space-y-4 border-t border-[#171b18]/12 pt-5">
                <h2 className="font-serif text-xl font-medium text-[#171b18]">{group.category}</h2>
                <ul className="space-y-3 text-sm leading-relaxed text-[#3d453f]">
                  {group.phrases.map((phrase) => (
                    <li key={phrase} className="border-b border-[#171b18]/6 pb-3 last:border-b-0">
                      “{phrase}”
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {tab === 'attune' && (
          <div className="grid gap-10 md:grid-cols-[1.2fr_0.8fr]">
            <div className="divide-y divide-[#171b18]/10">
              {ATTUNE_STEPS.map((step) => (
                <div key={step.title} className="flex items-baseline gap-5 py-4">
                  <span className="w-7 shrink-0 font-serif text-2xl font-medium text-[#1c5e44]">
                    {step.letter}
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-[#171b18]">{step.title}</h3>
                    <p className="mt-0.5 text-sm leading-relaxed text-[#535c55]">{step.detail}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-4 self-start rounded-xl bg-[#154533] p-6 text-white">
              <p className="text-xs font-medium text-[#8ee0b7]">Physiological flooding</p>
              <h2 className="font-serif text-2xl font-medium [text-wrap:balance]">
                Why the 20-minute break works
              </h2>
              <p className="text-sm leading-relaxed text-white/80">
                When heart rates climb past ~100 bpm, adrenaline blocks empathy and creative problem
                solving. Stepping apart for at least 20 minutes—with a clear agreed return
                time—lets both bodies return to baseline so real dialogue can resume.
              </p>
              <p className="border-t border-white/15 pt-4 text-xs text-white/75">
                Behind many recurring disagreements lies a deeper value or fear—what the Gottmans
                call the Dreams Within Conflict.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
