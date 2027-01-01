import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEvaluationTurn,
  computeListenerZone,
  computeSpeakerZone,
  deriveListenerCue,
  deriveSpeakerCue,
  formatDuration,
  isSessionSummary,
  resolveActiveHorseman,
  resolveEffectiveSpeaker,
  SPEAKER_CUE_COPY,
  LISTENER_CUE_COPY,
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

test('resolveActiveHorseman and computeSpeakerZone catch split contempt probability', () => {
  const raw = baseRaw({
    speakerHorseman: 'criticism',
    speakerHorsemanConfidence: 0.46,
    speakerHorsemanProbabilities: {
      criticism: 0.46,
      contempt: 0.44,
      defensiveness: 0,
      stonewalling: 0,
      none: 0.1,
    },
  });
  assert.equal(resolveActiveHorseman(raw), 'contempt');
  assert.equal(computeSpeakerZone(raw), 'red');
});

test('resolveActiveHorseman and computeSpeakerZone catch split non-contempt horsemen', () => {
  const raw = baseRaw({
    speakerHealth: 3.1,
    speakerGentleStartup: 0.7,
    speakerHorseman: 'none',
    speakerHorsemanConfidence: 0.35,
    speakerHorsemanProbabilities: {
      criticism: 0.35,
      defensiveness: 0.3,
      contempt: 0,
      stonewalling: 0,
      none: 0.35,
    },
    speakerRepairAttempt: 0.1,
  });
  assert.equal(resolveActiveHorseman(raw), 'criticism');
  assert.equal(computeSpeakerZone(raw), 'yellow');
});

test('resolveEffectiveSpeaker enforces probability margin to prevent speaker flapping', () => {
  const closeWithSamples = baseRaw({
    attributedSpeaker: 'partner_b',
    attributedSpeakerConfidence: 0.51,
    attributedSpeakerProbabilities: {
      partner_a: 0.49,
      partner_b: 0.51,
      both_overlapping: 0,
      unclear: 0,
    },
  });
  assert.equal(resolveEffectiveSpeaker(closeWithSamples, 'partner_a', true), 'partner_a');

  const clearWithSamples = baseRaw({
    attributedSpeaker: 'partner_b',
    attributedSpeakerConfidence: 0.62,
    attributedSpeakerProbabilities: {
      partner_a: 0.35,
      partner_b: 0.62,
      both_overlapping: 0.02,
      unclear: 0.01,
    },
  });
  assert.equal(resolveEffectiveSpeaker(clearWithSamples, 'partner_a', true), 'partner_b');

  const closeWithoutSamples = baseRaw({
    attributedSpeaker: 'partner_b',
    attributedSpeakerConfidence: 0.76,
    attributedSpeakerProbabilities: {
      partner_a: 0.45,
      partner_b: 0.55,
      both_overlapping: 0,
      unclear: 0,
    },
  });
  assert.equal(resolveEffectiveSpeaker(closeWithoutSamples, 'partner_a', false), 'partner_a');
});

test('deriveSpeakerCue and deriveListenerCue synthesize consistent cues across scenarios', () => {
  const calmRaw = baseRaw({ listenerHealth: 3.5 });
  assert.equal(
    deriveSpeakerCue({ speakerZone: 'green', activeHorseman: 'none', raw: calmRaw, suggestBreak: false }),
    'affirm_keep_going'
  );
  assert.equal(
    deriveListenerCue({
      listenerZone: 'green',
      speakerZone: 'green',
      activeHorseman: 'none',
      raw: calmRaw,
      repairDetected: false,
      dreamDetected: false,
      suggestBreak: false,
    }),
    'affirm_attuned'
  );

  // Repair + dream cues
  assert.equal(
    deriveListenerCue({
      listenerZone: 'green',
      speakerZone: 'green',
      activeHorseman: 'none',
      raw: calmRaw,
      repairDetected: true,
      dreamDetected: true,
      suggestBreak: false,
    }),
    'accept_repair'
  );
  assert.equal(
    deriveListenerCue({
      listenerZone: 'green',
      speakerZone: 'green',
      activeHorseman: 'none',
      raw: calmRaw,
      repairDetected: false,
      dreamDetected: true,
      suggestBreak: false,
    }),
    'ask_dream_underneath'
  );

  // Contempt / criticism / defensiveness / stonewalling / off-topic / flooding
  assert.equal(
    deriveSpeakerCue({ speakerZone: 'red', activeHorseman: 'contempt', raw: calmRaw, suggestBreak: false }),
    'drop_sarcasm_reset'
  );
  assert.equal(
    deriveSpeakerCue({ speakerZone: 'yellow', activeHorseman: 'criticism', raw: calmRaw, suggestBreak: false }),
    'use_i_statement'
  );
  assert.equal(
    deriveSpeakerCue({ speakerZone: 'yellow', activeHorseman: 'defensiveness', raw: calmRaw, suggestBreak: false }),
    'take_responsibility'
  );
  assert.equal(
    deriveSpeakerCue({ speakerZone: 'yellow', activeHorseman: 'stonewalling', raw: calmRaw, suggestBreak: false }),
    'take_20_min_break'
  );
  assert.equal(
    deriveSpeakerCue({
      speakerZone: 'yellow',
      activeHorseman: 'none',
      raw: baseRaw({ speakerOnTopic: 0.3 }),
      suggestBreak: false,
    }),
    'stick_to_one_topic'
  );
  assert.equal(
    deriveSpeakerCue({ speakerZone: 'red', activeHorseman: 'none', raw: baseRaw({ floodingRisk: 2.3 }), suggestBreak: true }),
    'take_20_min_break'
  );

  // Paraphrase & buildEvaluationTurn uses derived cues even when raw cues are omitted
  const turn = buildEvaluationTurn({
    id: 't-derived',
    timestamp: 123,
    source: 'text',
    fallbackSpeakerId: 'partner_a',
    hasVoiceSamples: false,
    raw: baseRaw({
      speakerCue: undefined,
      listenerCue: undefined,
      speakerHorseman: 'criticism',
      speakerHorsemanConfidence: 0.85,
      speakerGentleStartup: 0.3,
      listenerHealth: 2.9,
      speakerOnTopic: 0.8,
    }),
  });
  assert.equal(turn.partnerSnapshots.partner_a.headline, SPEAKER_CUE_COPY.use_i_statement.headline);
  assert.equal(turn.partnerSnapshots.partner_b.headline, LISTENER_CUE_COPY.drop_defenses.headline);

  const paraphraseCue = deriveListenerCue({
    listenerZone: 'green',
    speakerZone: 'green',
    activeHorseman: 'none',
    raw: baseRaw({ listenerHealth: 2.8, speakerOnTopic: 0.8 }),
    repairDetected: false,
    dreamDetected: false,
    suggestBreak: false,
  });
  assert.equal(paraphraseCue, 'paraphrase_back');
});

test('computeSpeakerZone, computeListenerZone, and combineOverallZone honor tail probabilities', () => {
  assert.equal(
    computeSpeakerZone(baseRaw({ floodingRisk: 1.9, floodingRiskProbabilities: { '3': 0.48 } })),
    'red'
  );
  assert.equal(
    computeListenerZone(baseRaw({ floodingRisk: 1.9, floodingRiskProbabilities: { '3': 0.52 } })),
    'red'
  );

  const redZoneTurn = buildEvaluationTurn({
    id: 't-red-prob',
    timestamp: 1,
    source: 'text',
    fallbackSpeakerId: 'partner_a',
    hasVoiceSamples: false,
    raw: baseRaw({
      conversationZone: 'yellow_caution',
      conversationZoneConfidence: 0.4,
      conversationZoneProbabilities: {
        green_steady: 0.05,
        yellow_caution: 0.38,
        red_pause: 0.57,
      },
    }),
  });
  assert.equal(redZoneTurn.overallZone, 'red');

  const yellowZoneTurn = buildEvaluationTurn({
    id: 't-yellow-prob',
    timestamp: 2,
    source: 'text',
    fallbackSpeakerId: 'partner_a',
    hasVoiceSamples: false,
    raw: baseRaw({
      conversationZone: 'green_steady',
      conversationZoneConfidence: 0.34,
      conversationZoneProbabilities: {
        green_steady: 0.3,
        yellow_caution: 0.35,
        red_pause: 0.35,
      },
    }),
  });
  assert.equal(yellowZoneTurn.overallZone, 'yellow');
});
