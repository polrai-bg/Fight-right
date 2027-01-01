import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCardTopicLabel,
  CARD_DECKS,
  CONVERSATION_CARDS,
  drawRandomCard,
  filterCardsByDeck,
  getDeckMeta,
  stepCard,
} from './card-deck';

test('card deck contains 6 curated decks with 5 cards each', () => {
  assert.equal(CARD_DECKS.length, 6);
  assert.equal(CONVERSATION_CARDS.length, 30);
  for (const deck of CARD_DECKS) {
    assert.equal(filterCardsByDeck(CONVERSATION_CARDS, deck.id).length, 5);
  }
});

test('filterCardsByDeck returns all cards for all filter and scoped subset per deck', () => {
  assert.equal(filterCardsByDeck(CONVERSATION_CARDS, 'all').length, 30);
  const loveMaps = filterCardsByDeck(CONVERSATION_CARDS, 'love_maps');
  assert.equal(loveMaps.every((c) => c.deckId === 'love_maps'), true);
});

test('drawRandomCard prefers unseen cards and avoids repeating current card on reset', () => {
  const subset = filterCardsByDeck(CONVERSATION_CARDS, 'fondness');
  const seenIds = subset.slice(0, 4).map((c) => c.id);
  const firstDraw = drawRandomCard(subset, { seenIds, currentId: subset[0].id, rng: () => 0 });
  assert.equal(firstDraw.resetSeen, false);
  assert.equal(firstDraw.card?.id, subset[4].id);

  const allSeen = subset.map((c) => c.id);
  const resetDraw = drawRandomCard(subset, {
    seenIds: allSeen,
    currentId: subset[4].id,
    rng: () => 0,
  });
  assert.equal(resetDraw.resetSeen, true);
  assert.notEqual(resetDraw.card?.id, subset[4].id);
});

test('drawRandomCard handles empty and single-card pools safely', () => {
  assert.deepEqual(drawRandomCard([]), { card: null, resetSeen: false });
  const single = [CONVERSATION_CARDS[0]];
  assert.deepEqual(drawRandomCard(single, { currentId: single[0].id }), {
    card: single[0],
    resetSeen: false,
  });
});

test('stepCard wraps forward and backward cleanly', () => {
  const subset = filterCardsByDeck(CONVERSATION_CARDS, 'repair');
  assert.equal(stepCard(subset, subset[0].id, 'prev')?.id, subset[4].id);
  assert.equal(stepCard(subset, subset[4].id, 'next')?.id, subset[0].id);
  assert.equal(stepCard(subset, subset[1].id, 'next')?.id, subset[2].id);
  assert.equal(stepCard([], null, 'next'), null);
});

test('buildCardTopicLabel and getDeckMeta produce concise readable labels', () => {
  const card = CONVERSATION_CARDS[0];
  assert.equal(getDeckMeta(card.deckId).shortLabel, 'Love Maps');
  assert.equal(buildCardTopicLabel(card), 'Love Maps: Current biggest stress');
});
