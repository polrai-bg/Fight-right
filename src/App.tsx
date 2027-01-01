import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  buildCardTopicLabel,
  type ConversationCard,
} from './lib/card-deck';
import {
  isSessionSummary,
  type OrientationMode,
  type PartnerId,
  type PartnerProfile,
  type SessionSummary,
  type VoiceSample,
} from './lib/gottman';
import CardDeckExperience from './components/CardDeckExperience';
import FightRightGuide from './components/FightRightGuide';
import SessionSummaryView from './components/SessionSummaryView';
import SetupView from './components/SetupView';
import TabletopSession from './components/TabletopSession';

type AppView = 'setup' | 'cards' | 'session' | 'guide' | 'history';

const STORAGE_KEY = 'attune_sessions_v1';

export default function App() {
  const [view, setView] = useState<AppView>('setup');
  const [partnerAName, setPartnerAName] = useState('Maya');
  const [partnerBName, setPartnerBName] = useState('Leo');
  const [startingSpeaker, setStartingSpeaker] = useState<PartnerId>('partner_a');
  const [topic, setTopic] = useState('Sharing household load');
  const [selectedCard, setSelectedCard] = useState<ConversationCard | null>(null);
  const [orientation, setOrientation] = useState<OrientationMode>('across');
  const [voiceSampleA, setVoiceSampleA] = useState<VoiceSample | null>(null);
  const [voiceSampleB, setVoiceSampleB] = useState<VoiceSample | null>(null);
  const [history, setHistory] = useState<SessionSummary[]>([]);
  const [latestSummary, setLatestSummary] = useState<SessionSummary | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setHistory(parsed.filter(isSessionSummary));
        }
      }
    } catch {
      // Ignore storage errors
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setView('session');
    }
  }, []);

  const updateHistory = useCallback(
    (updater: (prev: SessionSummary[]) => SessionSummary[]) => {
      setHistory((prev) => {
        const next = updater(prev);
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
    },
    []
  );

  const handleStartSession = () => {
    setLatestSummary(null);
    setView('session');
  };

  const handleStartWithCard = (card: ConversationCard) => {
    setSelectedCard(card);
    setTopic(buildCardTopicLabel(card));
    setLatestSummary(null);
    setView('session');
  };

  const handleStartWithCard = (card: ConversationCard) => {
    setSelectedCard(card);
    setTopic(buildCardTopicLabel(card));
    setLatestSummary(null);
    setView('session');
  };

  const handleEndSession = (summary: SessionSummary) => {
    setLatestSummary(summary);
    updateHistory((prev) => [summary, ...prev].slice(0, 50));
    setView('history');
  };

  const handleDeleteSession = (id: string) => {
    updateHistory((prev) => prev.filter((s) => s.id !== id));
    if (latestSummary?.id === id) {
      setLatestSummary(null);
    }
  };

  const partnerAProfile = useMemo<PartnerProfile>(
    () => ({
      id: 'partner_a',
      name: partnerAName.trim() || 'Partner A',
      role: startingSpeaker === 'partner_a' ? 'speaker' : 'listener',
      voiceSample: voiceSampleA,
    }),
    [partnerAName, startingSpeaker, voiceSampleA]
  );

  const partnerBProfile = useMemo<PartnerProfile>(
    () => ({
      id: 'partner_b',
      name: partnerBName.trim() || 'Partner B',
      role: startingSpeaker === 'partner_b' ? 'speaker' : 'listener',
      voiceSample: voiceSampleB,
    }),
    [partnerBName, startingSpeaker, voiceSampleB]
  );

  if (view === 'session') {
    return (
      <TabletopSession
        partnerA={partnerAProfile}
        partnerB={partnerBProfile}
        topic={topic.trim() || 'Open check-in'}
        initialCard={selectedCard}
        orientation={orientation}
        onChangeOrientation={setOrientation}
        onEndSession={handleEndSession}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f5f2] text-[#171b18]">
      <header className="sticky top-0 z-30 border-b border-[#171b18]/10 bg-[#f4f5f2]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-5 sm:px-8">
          <button
            type="button"
            onClick={() => setView('setup')}
            className="font-serif text-xl font-semibold tracking-tight text-[#171b18] whitespace-nowrap shrink-0"
          >
            Attune
          </button>

          <nav aria-label="Primary navigation" className="flex items-center gap-5 text-sm font-medium sm:gap-6">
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
              onClick={() => setView('cards')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'cards'
                  ? 'text-[#171b18] underline decoration-[#1c5e44] underline-offset-8'
                  : 'text-[#535c55] hover:text-[#171b18]'
              }`}
            >
              Card Deck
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

          {view === 'cards' && (
            <CardDeckExperience
              mode="standalone"
              initialCardId={selectedCard?.id ?? null}
              onSelectCard={handleStartWithCard}
            />
          )}

          {view === 'cards' && (
            <CardDeckExperience
              mode="standalone"
              initialCardId={selectedCard?.id ?? null}
              onSelectCard={handleStartWithCard}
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
