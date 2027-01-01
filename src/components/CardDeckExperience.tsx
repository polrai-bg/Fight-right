import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FlipVertical2,
  Shuffle,
} from 'lucide-react';
import {
  CARD_DECKS,
  CONVERSATION_CARDS,
  drawRandomCard,
  filterCardsByDeck,
  getDeckMeta,
  stepCard,
  type ConversationCard,
  type DeckFilter,
} from '../lib/card-deck';

interface CardDeckExperienceProps {
  mode: 'standalone' | 'drawer';
  initialCardId?: string | null;
  defaultMirror?: boolean;
  primaryActionLabel?: string;
  onSelectCard?: (card: ConversationCard) => void;
  onPulledCardChange?: (card: ConversationCard) => void;
}

export default function CardDeckExperience({
  mode,
  initialCardId = null,
  defaultMirror = false,
  primaryActionLabel,
  onSelectCard,
  onPulledCardChange,
}: CardDeckExperienceProps) {
  const [deckFilter, setDeckFilter] = useState<DeckFilter>('all');
  const [currentCardId, setCurrentCardId] = useState<string>(
    initialCardId && CONVERSATION_CARDS.some((c) => c.id === initialCardId)
      ? initialCardId
      : CONVERSATION_CARDS[0].id
  );
  const [seenIds, setSeenIds] = useState<string[]>([
    initialCardId && CONVERSATION_CARDS.some((c) => c.id === initialCardId)
      ? initialCardId
      : CONVERSATION_CARDS[0].id,
  ]);
  const [mirrorAcross, setMirrorAcross] = useState(defaultMirror);
  const [direction, setDirection] = useState<1 | -1>(1);

  const visibleCards = useMemo(
    () => filterCardsByDeck(CONVERSATION_CARDS, deckFilter),
    [deckFilter]
  );

  const currentIndex = useMemo(() => {
    const idx = visibleCards.findIndex((c) => c.id === currentCardId);
    return idx >= 0 ? idx : 0;
  }, [visibleCards, currentCardId]);

  const currentCard = visibleCards[currentIndex] ?? CONVERSATION_CARDS[0];
  const deckMeta = getDeckMeta(currentCard.deckId);

  const markSeen = (card: ConversationCard, resetPool = false) => {
    setSeenIds((prev) => {
      if (resetPool) return [card.id];
      return prev.includes(card.id) ? prev : [...prev, card.id];
    });
    onPulledCardChange?.(card);
  };

  const handleFilterChange = (next: DeckFilter) => {
    setDeckFilter(next);
    const pool = filterCardsByDeck(CONVERSATION_CARDS, next);
    if (pool.length === 0) return;
    const stillInPool = pool.find((c) => c.id === currentCardId);
    if (!stillInPool) {
      setDirection(1);
      setCurrentCardId(pool[0].id);
      markSeen(pool[0]);
    }
  };

  const handleDrawRandom = () => {
    const { card, resetSeen } = drawRandomCard(visibleCards, {
      seenIds,
      currentId: currentCard.id,
    });
    if (!card) return;
    setDirection(1);
    setCurrentCardId(card.id);
    if (resetSeen) {
      const outsidePool = seenIds.filter((id) => !visibleCards.some((c) => c.id === id));
      setSeenIds([...outsidePool, card.id]);
      onPulledCardChange?.(card);
    } else {
      markSeen(card);
    }
  };

  const handleStep = (dir: 'next' | 'prev') => {
    const next = stepCard(visibleCards, currentCard.id, dir);
    if (!next) return;
    setDirection(dir === 'next' ? 1 : -1);
    setCurrentCardId(next.id);
    markSeen(next);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = stepCard(visibleCards, currentCard.id, 'next');
        if (next) {
          setDirection(1);
          setCurrentCardId(next.id);
          setSeenIds((prev) => (prev.includes(next.id) ? prev : [...prev, next.id]));
          onPulledCardChange?.(next);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prevCard = stepCard(visibleCards, currentCard.id, 'prev');
        if (prevCard) {
          setDirection(-1);
          setCurrentCardId(prevCard.id);
          setSeenIds((prev) => (prev.includes(prevCard.id) ? prev : [...prev, prevCard.id]));
          onPulledCardChange?.(prevCard);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visibleCards, currentCard.id, onPulledCardChange]);

  const seenInDeck = visibleCards.filter((c) => seenIds.includes(c.id)).length;
  const actionLabel =
    primaryActionLabel ?? (mode === 'drawer' ? 'Use as topic' : 'Start with this card');

  return (
    <div className={mode === 'standalone' ? 'mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 sm:py-12' : 'space-y-5'}>
      {mode === 'standalone' && (
        <div className="flex flex-col justify-between gap-5 border-b border-[#171b18]/10 pb-7 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-[#1c5e44]">
              Inspired by Gottman Card Decks
            </p>
            <h1 className="font-serif text-3xl font-medium tracking-tight text-[#171b18] [text-wrap:balance] sm:text-4xl">
              Pull a card to spark a deeper conversation
            </h1>
            <p className="text-sm leading-relaxed text-[#535c55] sm:text-base">
              Choose a deck to explore each other’s inner world, build fondness, or ease into a
              recurring topic before starting your tabletop session.
            </p>
          </div>
          <p className="font-mono text-xs tabular-nums text-[#535c55] shrink-0">
            {seenInDeck} of {visibleCards.length} explored
          </p>
        </div>
      )}

      {/* Deck filter bar */}
      <div
        role="tablist"
        aria-label="Conversation card decks"
        className={`${
          mode === 'standalone' ? 'mt-7' : ''
        } flex flex-wrap items-center gap-1 rounded-lg bg-[#ebede8] p-1`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={deckFilter === 'all'}
          onClick={() => handleFilterChange('all')}
          className={`min-h-[38px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            deckFilter === 'all'
              ? 'bg-white text-[#171b18] shadow-sm'
              : 'text-[#535c55] hover:text-[#171b18]'
          }`}
        >
          All decks
        </button>
        {CARD_DECKS.map((deck) => (
          <button
            key={deck.id}
            type="button"
            role="tab"
            aria-selected={deckFilter === deck.id}
            onClick={() => handleFilterChange(deck.id)}
            className={`min-h-[38px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              deckFilter === deck.id
                ? 'bg-white text-[#171b18] shadow-sm'
                : 'text-[#535c55] hover:text-[#171b18]'
            }`}
          >
            {deck.shortLabel}
          </button>
        ))}
      </div>

      {/* Active card stage */}
      <div className={mode === 'standalone' ? 'mt-7' : 'mt-1'}>
        <div className="relative mx-auto max-w-3xl">
          {/* Tactile underlying stacked card shadow */}
          <div
            aria-hidden="true"
            className="absolute inset-x-3 -bottom-2 top-2 rounded-2xl bg-[#dfe3dc]"
          />

          <div
            data-testid="active-conversation-card"
            className="relative overflow-hidden rounded-2xl border border-[#171b18]/10 bg-white shadow-sm shadow-[#171b18]/[0.05]"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${currentCard.id}-${mirrorAcross ? 'mirrored' : 'single'}`}
                initial={{ opacity: 0, x: direction * 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -18 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col"
              >
                {/* Mirrored upside-down prompt for partner sitting across the table */}
                {mirrorAcross && (
                  <div className="rotate-180 border-t border-[#171b18]/10 bg-[#154533] px-6 py-5 text-white sm:px-8 sm:py-6">
                    <p className="text-xs font-medium text-[#8ee0b7]">
                      {deckMeta.label} · {currentCard.title}
                    </p>
                    <p className="mt-2 font-serif text-xl font-medium leading-snug [text-wrap:balance] sm:text-2xl">
                      {currentCard.prompt}
                    </p>
                  </div>
                )}

                <div className="px-6 py-6 sm:px-9 sm:py-8">
                  <div className="flex items-center justify-between gap-4 text-xs text-[#535c55]">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-semibold text-[#1c5e44]">{deckMeta.label}</span>
                      <span aria-hidden="true" className="text-[#171b18]/25">
                        ·
                      </span>
                      <span className="truncate">{currentCard.title}</span>
                    </div>
                    <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                      {String(currentIndex + 1).padStart(2, '0')} /{' '}
                      {String(visibleCards.length).padStart(2, '0')}
                    </span>
                  </div>

                  <p
                    className={`mt-5 font-serif font-medium leading-[1.2] tracking-tight text-[#171b18] [text-wrap:balance] ${
                      mode === 'drawer' ? 'text-2xl sm:text-3xl' : 'text-2xl sm:text-[2.15rem]'
                    }`}
                  >
                    {currentCard.prompt}
                  </p>

                  <div className="mt-6 border-t border-[#171b18]/10 pt-4">
                    <p className="text-xs font-medium text-[#535c55]">Listener cue</p>
                    <p className="mt-1 text-sm leading-relaxed text-[#3d453f]">
                      {currentCard.listenerTip}
                    </p>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Deck controls */}
        <div className="mx-auto mt-7 flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleStep('prev')}
              aria-label="Previous card"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#171b18]/15 bg-white text-[#171b18] transition-colors hover:bg-[#ebede8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c5e44]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleDrawRandom}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#171b18]/15 bg-white px-4 text-xs font-semibold text-[#171b18] transition-colors hover:bg-[#ebede8] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c5e44]"
            >
              <Shuffle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Pull another card</span>
            </button>

            <button
              type="button"
              onClick={() => handleStep('next')}
              aria-label="Next card"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#171b18]/15 bg-white text-[#171b18] transition-colors hover:bg-[#ebede8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c5e44]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMirrorAcross((prev) => !prev)}
              aria-pressed={mirrorAcross}
              aria-label={
                mirrorAcross
                  ? 'Show single upright card'
                  : 'Mirror card upside-down for partner across'
              }
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c5e44] ${
                mirrorAcross
                  ? 'border-[#1c5e44] bg-[#154533] text-white'
                  : 'border-[#171b18]/15 bg-white text-[#535c55] hover:bg-[#ebede8] hover:text-[#171b18]'
              }`}
            >
              <FlipVertical2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{mirrorAcross ? 'Mirrored' : 'Mirror'}</span>
            </button>
          </div>

          {onSelectCard && (
            <button
              type="button"
              onClick={() => onSelectCard(currentCard)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#1c5e44] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#154533] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c5e44] focus-visible:ring-offset-2"
            >
              <span>{actionLabel}</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Deck overview index in standalone mode */}
        {mode === 'standalone' && (
          <div className="mt-12 border-t border-[#171b18]/10 pt-8">
            <h2 className="font-serif text-xl font-medium text-[#171b18]">Browse all six decks</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {CARD_DECKS.map((deck) => {
                const count = filterCardsByDeck(CONVERSATION_CARDS, deck.id).length;
                const isSelected = deckFilter === deck.id;
                return (
                  <button
                    key={deck.id}
                    type="button"
                    onClick={() => handleFilterChange(deck.id)}
                    className={`flex flex-col items-start rounded-xl p-5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#154533] text-white'
                        : 'bg-white text-[#171b18] shadow-sm shadow-[#171b18]/[0.03] hover:bg-[#ebede8]'
                    }`}
                  >
                    <p
                      className={`font-mono text-xs tabular-nums ${
                        isSelected ? 'text-[#8ee0b7]' : 'text-[#535c55]'
                      }`}
                    >
                      {count} cards
                    </p>
                    <p className="mt-1.5 font-serif text-lg font-medium">{deck.label}</p>
                    <p
                      className={`mt-1 text-xs leading-relaxed ${
                        isSelected ? 'text-white/80' : 'text-[#535c55]'
                      }`}
                    >
                      {deck.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
