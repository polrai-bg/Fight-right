import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEvaluationTurn,
  computeListenerZone,
  computeSpeakerZone,
  formatDuration,
  isSessionSummary,
  resolveEffectiveSpeaker,
  summarizeSession,
  type RawDecisionsOutput,
} from './gottman.ts';

function baseRaw(overrides: Partial<RawDecisionsOutput> = {}): RawDecisionsOutput {
  return {
    attributedSpeaker: 'partner_a',
    attributedSpeakerConfidence: 0.9,
    isInterrupting: 0.05,
    speakerHealth: 3.6,
    speakerOnTopic: 0.92,
    speakerGentleStartup: 0.88,
    speakerRespectful: 0.95,
    speakerHorseman: 'none',
    speakerHorsemanConfidence: 0.85,
    speakerRepairAttempt: 0.1,
    speakerCue: 'affirm_keep_going',
    listenerHealth: 3.5,
    listenerValidating: 0.86,
    listenerEngaged: 0.92,
    listenerNonDefensive: 0.89,
    listenerCue: 'affirm_attuned',
    floodingRisk: 0.3,
    mentionsCoreDream: 0.15,
    conversationZone: 'green_steady',
    conversationZoneConfidence: 0.9,
    ...overrides,
  };
}

test('computeSpeakerZone returns green for gentle, on-topic, respectful speech', () => {
  assert.equal(computeSpeakerZone(baseRaw()), 'green');
});

test('computeSpeakerZone escalates to yellow on criticism without repair even when other metrics are high', () => {
  assert.equal(
    computeSpeakerZone(
      baseRaw({
        speakerHealth: 3.1,
        speakerGentleStartup: 0.7,
        speakerHorseman: 'criticism',
        speakerHorsemanConfidence: 0.78,
        speakerRepairAttempt: 0.1,
      })
    ),
    'yellow'
  );
});

test('computeSpeakerZone stays green when repair offsets mild non-contempt horseman and metrics are healthy', () => {
  assert.equal(
    computeSpeakerZone(
      baseRaw({
        speakerHealth: 3.1,
        speakerGentleStartup: 0.7,
        speakerHorseman: 'defensiveness',
        speakerHorsemanConfidence: 0.65,
        speakerRepairAttempt: 0.8,
      })
    ),
    'green'
  );
});

test('computeSpeakerZone escalates to red on contempt or severe flooding', () => {
  assert.equal(
    computeSpeakerZone(
      baseRaw({ speakerHorseman: 'contempt', speakerHorsemanConfidence: 0.72 })
    ),
    'red'
  );
  assert.equal(computeSpeakerZone(baseRaw({ floodingRisk: 2.6 })), 'red');
});

test('computeListenerZone detects interrupting and defensiveness', () => {
  assert.equal(computeListenerZone(baseRaw({ isInterrupting: 0.8 })), 'red');
  assert.equal(
    computeListenerZone(baseRaw({ listenerValidating: 0.25, listenerNonDefensive: 0.35 })),
    'yellow'
  );
});

test('resolveEffectiveSpeaker respects voice sample confidence thresholds', () => {
  assert.equal(
    resolveEffectiveSpeaker(
      baseRaw({ attributedSpeaker: 'partner_b', attributedSpeakerConfidence: 0.62 }),
      'partner_a',
      true
    ),
    'partner_b'
  );
  assert.equal(
    resolveEffectiveSpeaker(
      baseRaw({ attributedSpeaker: 'partner_b', attributedSpeakerConfidence: 0.62 }),
      'partner_a',
      false
    ),
    'partner_a'
  );
});

test('buildEvaluationTurn assigns independent perspectives to each partner', () => {
  const turn = buildEvaluationTurn({
    id: 't1',
    timestamp: 1000,
    source: 'text',
    excerpt: 'You never listen to me.',
    fallbackSpeakerId: 'partner_a',
    hasVoiceSamples: false,
    raw: baseRaw({
      attributedSpeaker: 'partner_a',
      speakerHealth: 0.8,
      speakerRespectful: 0.15,
      speakerHorseman: 'contempt',
      speakerHorsemanConfidence: 0.9,
      speakerCue: 'drop_sarcasm_reset',
      listenerHealth: 3.1,
      listenerValidating: 0.65,
      listenerEngaged: 0.85,
      listenerNonDefensive: 0.75,
      floodingRisk: 2.2,
      conversationZone: 'red_pause',
    }),
  });

  assert.equal(turn.partnerSnapshots.partner_a.zone, 'red');
  assert.equal(turn.partnerSnapshots.partner_b.zone, 'yellow');
  assert.equal(turn.suggestBreak, true);
  assert.equal(turn.partnerSnapshots.partner_a.horsemanAntidote, 'Appreciation & Respect');
});

test('summarizeSession aggregates zone counts, repairs, horsemen, and dreams', () => {
  const t1 = buildEvaluationTurn({
    id: 't1',
    timestamp: 1000,
    source: 'text',
    fallbackSpeakerId: 'partner_a',
    hasVoiceSamples: false,
    raw: baseRaw({ speakerRepairAttempt: 0.8, mentionsCoreDream: 0.75 }),
  });
  const t2 = buildEvaluationTurn({
    id: 't2',
    timestamp: 5000,
    source: 'text',
    fallbackSpeakerId: 'partner_b',
    hasVoiceSamples: false,
    raw: baseRaw({
      attributedSpeaker: 'partner_b',
      speakerHealth: 1.8,
      speakerHorseman: 'defensiveness',
      speakerHorsemanConfidence: 0.82,
    }),
  });

  const summary = summarizeSession({
    id: 's1',
    startedAt: 0,
    endedAt: 125000,
    topic: 'Weekend plans',
    partnerAName: 'Maya',
    partnerBName: 'Leo',
    turns: [t1, t2],
    breaksTaken: 1,
  });

  assert.equal(summary.durationSec, 125);
  assert.equal(summary.repairsOffered, 1);
  assert.equal(summary.dreamsSpotted, 1);
  assert.equal(summary.horsemenCounts.defensiveness, 1);
  assert.equal(summary.partnerAZoneCounts.green, 2);
  assert.equal(summary.partnerBZoneCounts.yellow, 1);
});

test('formatDuration pads minutes and seconds cleanly', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(125), '02:05');
  assert.equal(formatDuration(1200), '20:00');
});

test('isSessionSummary validates persisted session shape', () => {
  const valid = summarizeSession({
    id: 's1',
    startedAt: 0,
    endedAt: 60000,
    topic: 'Check-in',
    partnerAName: 'Maya',
    partnerBName: 'Leo',
    turns: [],
    breaksTaken: 0,
  });
  assert.equal(isSessionSummary(valid), true);
  assert.equal(isSessionSummary(null), false);
  assert.equal(isSessionSummary({ id: 'broken' }), false);
});
