export type DeckId =
  | 'love_maps'
  | 'open_ended'
  | 'fondness'
  | 'rituals'
  | 'dreams'
  | 'repair';

export type DeckFilter = 'all' | DeckId;

export interface DeckMeta {
  id: DeckId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ConversationCard {
  id: string;
  deckId: DeckId;
  title: string;
  prompt: string;
  listenerTip: string;
}

export const CARD_DECKS: readonly DeckMeta[] = [
  {
    id: 'love_maps',
    label: 'Love Maps',
    shortLabel: 'Love Maps',
    description: 'Deepen your knowledge of each other’s inner world, stresses, and joys.',
  },
  {
    id: 'open_ended',
    label: 'Open-Ended Questions',
    shortLabel: 'Open-Ended',
    description: 'Exploratory prompts that invite curiosity beyond yes-or-no answers.',
  },
  {
    id: 'fondness',
    label: 'Fondness & Admiration',
    shortLabel: 'Fondness',
    description: 'Strengthen respect and warmth by naming what you value in each other.',
  },
  {
    id: 'rituals',
    label: 'Rituals of Connection',
    shortLabel: 'Rituals',
    description: 'Small daily and weekly habits that help you keep turning toward one another.',
  },
  {
    id: 'dreams',
    label: 'Dreams Within Conflict',
    shortLabel: 'Dreams',
    description: 'Uncover the deeper hopes, values, and stories beneath recurring tensions.',
  },
  {
    id: 'repair',
    label: 'Repair & Reset',
    shortLabel: 'Repair',
    description: 'Gentle openers for softening a tense moment or reconnecting after a clash.',
  },
];

export const CONVERSATION_CARDS: readonly ConversationCard[] = [
  // Love Maps (5)
  {
    id: 'lm-1',
    deckId: 'love_maps',
    title: 'Current biggest stress',
    prompt: 'What is weighing on your mind the most this week outside of our relationship?',
    listenerTip: 'Ask one curious follow-up before offering any advice or solutions.',
  },
  {
    id: 'lm-2',
    deckId: 'love_maps',
    title: 'Upcoming bright spot',
    prompt: 'What is one moment you are genuinely looking forward to in the next month?',
    listenerTip: 'Reflect back why that moment matters to them and share how it makes you feel.',
  },
  {
    id: 'lm-3',
    deckId: 'love_maps',
    title: 'Feeling truly rested',
    prompt: 'When did you last feel completely rested and unhurried, and what helped create that?',
    listenerTip: 'Notice the specific details they name—quiet time, nature, company, or fewer tasks.',
  },
  {
    id: 'lm-4',
    deckId: 'love_maps',
    title: 'Close friends right now',
    prompt: 'Which friend or family member has been on your heart lately, and what is going on with them?',
    listenerTip: 'Listen for whether they want support, empathy, or simply to feel caught up.',
  },
  {
    id: 'lm-5',
    deckId: 'love_maps',
    title: 'A quiet worry',
    prompt: 'Is there a small worry you have been carrying alone that would feel lighter if I knew about it?',
    listenerTip: 'Validate the feeling first—avoid brushing it off with “you’ll be fine.”',
  },

  // Open-Ended Questions (5)
  {
    id: 'oe-1',
    deckId: 'open_ended',
    title: 'Where life feels stretched',
    prompt: 'Where in your daily routine do you feel the most stretched thin right now?',
    listenerTip: 'Summarize what sounds hardest before brainstorming any changes.',
  },
  {
    id: 'oe-2',
    deckId: 'open_ended',
    title: 'What home means',
    prompt: 'How do you want our home to feel on an ordinary weeknight?',
    listenerTip: 'Compare notes gently—two different ideals can both have value.',
  },
  {
    id: 'oe-3',
    deckId: 'open_ended',
    title: 'A season of growth',
    prompt: 'What part of yourself feels like it is quietly changing or growing this year?',
    listenerTip: 'Stay open and curious about who they are becoming today.',
  },
  {
    id: 'oe-4',
    deckId: 'open_ended',
    title: 'Making hard talks safer',
    prompt: 'What helps you feel safest when we bring up a topic where we disagree?',
    listenerTip: 'Note one concrete cue—tone, pacing, touch, or timing—you can practice next time.',
  },
  {
    id: 'oe-5',
    deckId: 'open_ended',
    title: 'Time you miss',
    prompt: 'What kind of time together have you been missing lately?',
    listenerTip: 'Listen for the underlying longing, not as a criticism of your schedule.',
  },

  // Fondness & Admiration (5)
  {
    id: 'fa-1',
    deckId: 'fondness',
    title: 'Small kindness noticed',
    prompt: 'What is one small thing I did recently that made your day easier or brighter?',
    listenerTip: 'Take in the appreciation fully without deflecting or minimizing it.',
  },
  {
    id: 'fa-2',
    deckId: 'fondness',
    title: 'A quality I admire',
    prompt: 'What strength or character trait do you admire most in how I handle difficult weeks?',
    listenerTip: 'Share a specific recent example that backs up what you admire.',
  },
  {
    id: 'fa-3',
    deckId: 'fondness',
    title: 'Favorite recent memory',
    prompt: 'What ordinary moment between us from the past month still makes you smile?',
    listenerTip: 'Let yourselves linger on the feeling of that moment for a full breath.',
  },
  {
    id: 'fa-4',
    deckId: 'fondness',
    title: 'Feeling cherished',
    prompt: 'When do you feel most appreciated and genuinely seen by me?',
    listenerTip: 'Ask what one simple phrase or gesture captures that best.',
  },
  {
    id: 'fa-5',
    deckId: 'fondness',
    title: 'Why I chose you',
    prompt: 'What first drew you to me that you still recognize in us today?',
    listenerTip: 'Paraphrase what touched you most about hearing that memory again.',
  },

  // Rituals of Connection (5)
  {
    id: 'rc-1',
    deckId: 'rituals',
    title: 'Reuniting after the day',
    prompt: 'What would make the first five minutes when we reconnect each evening feel calmer and warmer?',
    listenerTip: 'Aim for one tiny, repeatable habit you both actually look forward to.',
  },
  {
    id: 'rc-2',
    deckId: 'rituals',
    title: 'Protecting phone-free time',
    prompt: 'Where during our week could we carve out 20 phone-free minutes just to talk?',
    listenerTip: 'Choose a realistic day and time instead of promising perfection.',
  },
  {
    id: 'rc-3',
    deckId: 'rituals',
    title: 'Parting ritual',
    prompt: 'How do you like us to say goodbye in the morning or before a busy stretch?',
    listenerTip: 'Notice whether a longer hug, quick check-in, or kind text lands best.',
  },
  {
    id: 'rc-4',
    deckId: 'rituals',
    title: 'Weekend rhythm',
    prompt: 'What balance of togetherness, errands, and solo recharge makes a weekend feel great to you?',
    listenerTip: 'Honor differing needs for rest and connection as valid realities.',
  },
  {
    id: 'rc-5',
    deckId: 'rituals',
    title: 'Celebrating small wins',
    prompt: 'How can we mark small milestones or hard weeks together instead of rushing straight to the next task?',
    listenerTip: 'Brainstorm low-effort rituals—a favorite meal, walk, or toast at the table.',
  },

  // Dreams Within Conflict (5)
  {
    id: 'dw-1',
    deckId: 'dreams',
    title: 'Why this issue matters',
    prompt: 'On a topic where we keep getting stuck, what deeper value or fear is sitting underneath for you?',
    listenerTip: 'Do not debate the logistics yet—reflect the value or fear they just named.',
  },
  {
    id: 'dw-2',
    deckId: 'dreams',
    title: 'Childhood echoes',
    prompt: 'Does the way this issue makes you feel remind you of anything from growing up?',
    listenerTip: 'Hold that story gently. Empathy lowers defensiveness fast.',
  },
  {
    id: 'dw-3',
    deckId: 'dreams',
    title: 'A dream you protect',
    prompt: 'What personal dream or priority feels threatened when we argue about time or money?',
    listenerTip: 'Ask “What would it look like for me to honor that dream alongside mine?”',
  },
  {
    id: 'dw-4',
    deckId: 'dreams',
    title: 'Freedom and closeness',
    prompt: 'Right now, do you feel more in need of independence or more in need of closeness?',
    listenerTip: 'Treat both needs as healthy and normal rather than opposing sides.',
  },
  {
    id: 'dw-5',
    deckId: 'dreams',
    title: 'Where I can bend',
    prompt: 'On our recurring disagreement, what is your core non-negotiable—and where could you stay flexible?',
    listenerTip: 'Thank them for being clear; clarity makes real compromise possible.',
  },

  // Repair & Reset (5)
  {
    id: 'rp-1',
    deckId: 'repair',
    title: 'What went sideways',
    prompt: 'Looking back at a recent tense moment, where did you first start feeling unheard or flooded?',
    listenerTip: 'Speak about your own inner experience without blaming the other person.',
  },
  {
    id: 'rp-2',
    deckId: 'repair',
    title: 'Owning my small part',
    prompt: 'What is even one small part of our last disagreement that I can own and apologize for honestly?',
    listenerTip: 'Receive a genuine apology warmly instead of re-litigating the whole argument.',
  },
  {
    id: 'rp-3',
    deckId: 'repair',
    title: 'Our best repair signal',
    prompt: 'When a conversation starts heating up, what phrase or gesture helps you receive a pause without feeling dismissed?',
    listenerTip: 'Agree on one cue you will both honor before the next hard talk.',
  },
  {
    id: 'rp-4',
    deckId: 'repair',
    title: 'Translating a sharp moment',
    prompt: 'If I said something harsher than I meant, what softer need was I actually trying to express?',
    listenerTip: 'Validate the softer need even if the earlier delivery stung.',
  },
  {
    id: 'rp-5',
    deckId: 'repair',
    title: 'Fresh restart',
    prompt: 'If we could press rewind on one conversation from this week, how would we start it gently together?',
    listenerTip: 'Practice saying the new gentle start-up out loud right now.',
  },
];

export function getDeckMeta(deckId: DeckId): DeckMeta {
  return CARD_DECKS.find((d) => d.id === deckId) ?? CARD_DECKS[0];
}

export function filterCardsByDeck(
  cards: readonly ConversationCard[],
  deck: DeckFilter
): ConversationCard[] {
  if (deck === 'all') return [...cards];
  return cards.filter((card) => card.deckId === deck);
}

export function drawRandomCard(
  cards: readonly ConversationCard[],
  options: {
    seenIds?: readonly string[];
    currentId?: string | null;
    rng?: () => number;
  } = {}
): { card: ConversationCard | null; resetSeen: boolean } {
  if (cards.length === 0) {
    return { card: null, resetSeen: false };
  }
  if (cards.length === 1) {
    return { card: cards[0], resetSeen: false };
  }

  const rng = options.rng ?? Math.random;
  const seenSet = new Set(options.seenIds ?? []);
  const unseen = cards.filter((c) => !seenSet.has(c.id) && c.id !== options.currentId);

  if (unseen.length > 0) {
    const idx = Math.min(unseen.length - 1, Math.floor(Math.max(0, rng()) * unseen.length));
    return { card: unseen[idx], resetSeen: false };
  }

  const fallbackPool = cards.filter((c) => c.id !== options.currentId);
  const idx = Math.min(
    fallbackPool.length - 1,
    Math.floor(Math.max(0, rng()) * fallbackPool.length)
  );
  return { card: fallbackPool[idx], resetSeen: true };
}

export function stepCard(
  cards: readonly ConversationCard[],
  currentId: string | null,
  direction: 'next' | 'prev'
): ConversationCard | null {
  if (cards.length === 0) return null;
  if (!currentId) return cards[0];
  const idx = cards.findIndex((c) => c.id === currentId);
  if (idx === -1) return cards[0];
  const delta = direction === 'next' ? 1 : -1;
  const nextIdx = (idx + delta + cards.length) % cards.length;
  return cards[nextIdx];
}

export function buildCardTopicLabel(card: ConversationCard): string {
  const deck = getDeckMeta(card.deckId);
  return `${deck.shortLabel}: ${card.title}`;
}
