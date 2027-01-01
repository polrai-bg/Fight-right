'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type {
  OrientationMode,
  PartnerId,
  SessionSummary,
  VoiceSample,
} from '@/lib/gottman';
import FightRightGuide from './FightRightGuide';
import SessionSummaryView from './SessionSummaryView';
import SetupView from './SetupView';
import TabletopSession from './TabletopSession';

type AppView = 'setup' | 'session' | 'guide' | 'history';

const STORAGE_KEY = 'attune_sessions_v1';

export default function AttuneApp() {
  const [view, setView] = useState<AppView>('setup');
  const [partnerAName, setPartnerAName] = useState('Maya');
  const [partnerBName, setPartnerBName] = useState('Leo');
  const [startingSpeaker, setStartingSpeaker] = useState<PartnerId>('partner_a');
  const [topic, setTopic] = useState('Sharing household load');
  const [orientation, setOrientation] = useState<OrientationMode>('across');
  const [voiceSampleA, setVoiceSampleA] = useState<VoiceSample | null>(null);
  const [voiceSampleB, setVoiceSampleB] = useState<VoiceSample | null>(null);
  const [history, setHistory] = useState<SessionSummary[]>([]);
  const [latestSummary, setLatestSummary] = useState<SessionSummary | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setHistory(parsed);
        }
      }
    } catch {
      // Ignore storage read errors in restricted contexts
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setView('session');
    }
  }, []);

  const persistHistory = (next: SessionSummary[]) => {
    setHistory(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const handleStartSession = () => {
    setLatestSummary(null);
    setView('session');
  };

  const handleEndSession = (summary: SessionSummary) => {
    setLatestSummary(summary);
    persistHistory([summary, ...history].slice(0, 50));
    setView('history');
  };

  const handleDeleteSession = (id: string) => {
    persistHistory(history.filter((s) => s.id !== id));
    if (latestSummary?.id === id) {
      setLatestSummary(null);
    }
  };

  if (view === 'session') {
    return (
      <TabletopSession
        partnerA={{
          id: 'partner_a',
          name: partnerAName.trim() || 'Partner A',
          role: startingSpeaker === 'partner_a' ? 'speaker' : 'listener',
          voiceSample: voiceSampleA,
        }}
        partnerB={{
          id: 'partner_b',
          name: partnerBName.trim() || 'Partner B',
          role: startingSpeaker === 'partner_b' ? 'speaker' : 'listener',
          voiceSample: voiceSampleB,
        }}
        topic={topic.trim() || 'Open check-in'}
        orientation={orientation}
        onChangeOrientation={setOrientation}
        onEndSession={handleEndSession}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f5f2] text-[#171b18]">
      {/* Clean 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#171b18]/10 bg-[#f4f5f2]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-5 sm:px-8">
          <button
            type="button"
            onClick={() => setView('setup')}
            className="font-serif text-xl font-semibold tracking-tight text-[#171b18] whitespace-nowrap shrink-0"
          >
            Attune
          </button>

          <nav aria-label="Primary navigation" className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setView('setup')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'setup'
                  ? 'text-[#171b18] underline decoration-[#1c5e44] underline-offset-8'
                  : 'text-[#535c55] hover:text-[#171b18]'
              }`}
            >
              Setup
            </button>
            <button
              type="button"
              onClick={() => setView('guide')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'guide'
                  ? 'text-[#171b18] underline decoration-[#1c5e44] underline-offset-8'
                  : 'text-[#535c55] hover:text-[#171b18]'
              }`}
            >
              Fight Right
            </button>
            <button
              type="button"
              onClick={() => setView('history')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'history'
                  ? 'text-[#171b18] underline decoration-[#1c5e44] underline-offset-8'
                  : 'text-[#535c55] hover:text-[#171b18]'
              }`}
            >
              History
            </button>
          </nav>

          <button
            type="button"
            onClick={handleStartSession}
            className="hidden min-h-[40px] items-center justify-center rounded-lg bg-[#1c5e44] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#154533] whitespace-nowrap shrink-0 sm:inline-flex"
          >
            Start session
          </button>
        </div>
      </header>

      <main className="flex-1">
        <motion.div
          key={view}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          {view === 'setup' && (
            <SetupView
              partnerAName={partnerAName}
              partnerBName={partnerBName}
              startingSpeaker={startingSpeaker}
              topic={topic}
              orientation={orientation}
              voiceSampleA={voiceSampleA}
              voiceSampleB={voiceSampleB}
              onChangePartnerAName={setPartnerAName}
              onChangePartnerBName={setPartnerBName}
              onChangeStartingSpeaker={setStartingSpeaker}
              onChangeTopic={setTopic}
              onChangeOrientation={setOrientation}
              onSetVoiceSample={(partner, sample) => {
                if (partner === 'partner_a') setVoiceSampleA(sample);
                else setVoiceSampleB(sample);
              }}
              onStart={handleStartSession}
            />
          )}

          {view === 'guide' && <FightRightGuide onStartConversation={handleStartSession} />}

          {view === 'history' && (
            <SessionSummaryView
              latestSummary={latestSummary}
              history={history}
              onStartNew={handleStartSession}
              onDeleteSession={handleDeleteSession}
            />
          )}
        </motion.div>
      </main>

      <footer className="border-t border-[#171b18]/8 py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 text-xs text-[#535c55] sm:px-8">
          <span>Attune · Conversations stay private on your device</span>
          <span>Informed by Gottman Institute &amp; Fight Right principles</span>
        </div>
      </footer>
    </div>
  );
}
