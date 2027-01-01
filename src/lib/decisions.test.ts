import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDecisionQuestions,
  buildEvaluationInput,
  isMultiSpeakerText,
  parseDecisionsAnswers,
} from './decisions.ts';

test('isMultiSpeakerText distinguishes single utterances from labelled multi-partner dialogue', () => {
  assert.equal(
    isMultiSpeakerText('I felt overwhelmed after work tonight.', 'Maya', 'Leo'),
    false
  );
  assert.equal(
    isMultiSpeakerText('Maya: I felt overwhelmed.\nMaya: And tired.', 'Maya', 'Leo'),
    false
  );
  assert.equal(
    isMultiSpeakerText('Maya: I felt overwhelmed.\nLeo: That makes sense, tell me more.', 'Maya', 'Leo'),
    true
  );
  assert.equal(
    isMultiSpeakerText('Speaker: First thought.\nListener: Second thought.', 'Maya', 'Leo'),
    true
  );
  assert.equal(
    isMultiSpeakerText('A: Hey.\nB: Hi there.', 'Maya', 'Leo'),
    true
  );
});

test('buildDecisionQuestions scopes question counts accurately and omits cue choices', () => {
  const singleText = buildDecisionQuestions({
    hasAudio: false,
    isDialogueText: false,
    partnerAName: 'Maya',
    partnerBName: 'Leo',
  });
  assert.equal(Object.keys(singleText).length, 9);
  assert.equal('speaker_cue' in singleText, false);
  assert.equal('listener_cue' in singleText, false);
  assert.equal('attributed_speaker' in singleText, false);
  assert.equal('listener_health' in singleText, false);

  const dialogueText = buildDecisionQuestions({
    hasAudio: false,
    isDialogueText: true,
    partnerAName: 'Maya',
    partnerBName: 'Leo',
  });
  assert.equal(Object.keys(dialogueText).length, 13);
  assert.equal('listener_health' in dialogueText, true);
  assert.equal('attributed_speaker' in dialogueText, false);
  assert.equal('speaker_cue' in dialogueText, false);
  assert.equal('listener_cue' in dialogueText, false);

  const audio = buildDecisionQuestions({
    hasAudio: true,
    isDialogueText: false,
    partnerAName: 'Maya',
    partnerBName: 'Leo',
  });
  assert.equal(Object.keys(audio).length, 15);
  assert.equal('attributed_speaker' in audio, true);
  assert.equal('is_interrupting' in audio, true);
  assert.equal('listener_health' in audio, true);
  assert.equal('speaker_cue' in audio, false);
  assert.equal('listener_cue' in audio, false);
});

test('buildEvaluationInput includes card prompt, enriched recent turns, and voice samples only for audio', () => {
  const textInput = buildEvaluationInput({
    partnerAName: 'Maya',
    partnerBName: 'Leo',
    fallbackSpeakerId: 'partner_a',
    topic: 'Evening check-in',
    activeCardPrompt: 'What mattered most today?',
    text: 'I really appreciated dinner.',
    voiceSamples: {
      partner_a: { data: 'AAA', mimeType: 'audio/webm' },
      partner_b: { data: 'BBB', mimeType: 'audio/webm' },
    },
    recentContext: [
      {
        speakerName: 'Leo',
        role: 'speaker',
        zone: 'yellow',
        headline: 'Offer a repair attempt',
        horseman: 'defensiveness',
        repairDetected: true,
        excerpt: 'Sorry I got snappy.',
      },
    ],
  });

  assert.equal(textInput.hasAudio, false);
  assert.equal(textInput.hasVoiceSamples, false);
  assert.equal(textInput.inputBlocks.some((b) => b.type === 'audio'), false);
  const headerText = textInput.inputBlocks[0].type === 'text' ? textInput.inputBlocks[0].text : '';
  assert.match(headerText, /What mattered most today\?/);
  assert.match(headerText, /yellow, defensiveness, repair/);

  const audioInput = buildEvaluationInput({
    partnerAName: 'Maya',
    partnerBName: 'Leo',
    fallbackSpeakerId: 'partner_a',
    topic: 'Evening check-in',
    audio: { data: 'CCC', mimeType: 'audio/webm' },
    voiceSamples: {
      partner_a: { data: 'AAA', mimeType: 'audio/webm' },
      partner_b: { data: 'BBB', mimeType: 'audio/webm' },
    },
  });
  assert.equal(audioInput.hasAudio, true);
  assert.equal(audioInput.hasVoiceSamples, true);
  assert.equal(audioInput.inputBlocks.filter((b) => b.type === 'audio').length, 3);
});

test('parseDecisionsAnswers skips unclear ambient audio clips', () => {
  const result = parseDecisionsAnswers(
    {
      attributed_speaker: {
        type: 'choice',
        choice: 'unclear',
        confidence: 0.72,
        probabilities: {
          partner_a: 0.12,
          partner_b: 0.1,
          both_overlapping: 0.06,
          unclear: 0.72,
        },
      },
    },
    {
      fallbackSpeakerId: 'partner_a',
      hasAudio: true,
      hasText: false,
      isDialogueText: false,
    }
  );
  assert.deepEqual(result, { skipped: true, reason: 'unclear_audio' });
});

test('parseDecisionsAnswers fuses overlap probability, preserves distributions, and sets neutral listener baseline for single-speaker text', () => {
  const audioResult = parseDecisionsAnswers(
    {
      attributed_speaker: {
        type: 'choice',
        choice: 'partner_b',
        confidence: 0.45,
        probabilities: {
          partner_a: 0.15,
          partner_b: 0.45,
          both_overlapping: 0.38,
          unclear: 0.02,
        },
      },
      is_interrupting: { type: 'noul', noul: 0.2 },
      speaker_health: { type: 'score', score: 2.2, confidence: 0.7 },
      speaker_on_topic: { type: 'noul', noul: 0.8 },
      speaker_gentle_startup: { type: 'noul', noul: 0.4 },
      speaker_respectful: { type: 'noul', noul: 0.6 },
      speaker_horseman: {
        type: 'choice',
        choice: 'criticism',
        confidence: 0.55,
        probabilities: {
          none: 0.2,
          criticism: 0.55,
          contempt: 0.15,
          defensiveness: 0.1,
          stonewalling: 0,
        },
      },
      speaker_repair_attempt: { type: 'noul', noul: 0.05 },
      listener_health: { type: 'score', score: 1.5, confidence: 0.6 },
      listener_validating: { type: 'noul', noul: 0.4 },
      listener_engaged: { type: 'noul', noul: 0.7 },
      listener_non_defensive: { type: 'noul', noul: 0.35 },
      flooding_risk: {
        type: 'score',
        score: 1.9,
        confidence: 0.65,
        probabilities: { '0': 0.05, '1': 0.25, '2': 0.45, '3': 0.25 },
      },
      mentions_core_dream: { type: 'noul', noul: 0.2 },
      conversation_zone: {
        type: 'choice',
        choice: 'yellow_caution',
        confidence: 0.6,
        probabilities: {
          green_steady: 0.15,
          yellow_caution: 0.6,
          red_pause: 0.25,
        },
      },
    },
    {
      fallbackSpeakerId: 'partner_a',
      hasAudio: true,
      hasText: false,
      isDialogueText: false,
    }
  );

  assert.equal(audioResult.skipped, false);
  if (!audioResult.skipped) {
    assert.equal(audioResult.raw.isInterrupting, 0.38);
    assert.equal(audioResult.raw.speakerHorsemanProbabilities?.criticism, 0.55);
    assert.equal(audioResult.raw.floodingRiskProbabilities?.['3'], 0.25);
    assert.equal(audioResult.raw.conversationZoneProbabilities?.yellow_caution, 0.6);
    assert.equal(audioResult.raw.attributedSpeakerProbabilities?.partner_b, 0.45);
    assert.equal(audioResult.raw.listenerHealth, 1.5);
  }

  const singleTextResult = parseDecisionsAnswers(
    {
      speaker_health: { type: 'score', score: 1.0, confidence: 0.8 },
      speaker_on_topic: { type: 'noul', noul: 0.7 },
      speaker_gentle_startup: { type: 'noul', noul: 0.1 },
      speaker_respectful: { type: 'noul', noul: 0.2 },
      speaker_horseman: { type: 'choice', choice: 'contempt', confidence: 0.9 },
      speaker_repair_attempt: { type: 'noul', noul: 0 },
      flooding_risk: { type: 'score', score: 1.8, confidence: 0.8 },
      mentions_core_dream: { type: 'noul', noul: 0.1 },
      conversation_zone: { type: 'choice', choice: 'red_pause', confidence: 0.9 },
    },
    {
      fallbackSpeakerId: 'partner_a',
      hasAudio: false,
      hasText: true,
      isDialogueText: false,
    }
  );

  assert.equal(singleTextResult.skipped, false);
  if (!singleTextResult.skipped) {
    assert.equal(singleTextResult.raw.listenerHealth, 3.2);
    assert.equal(singleTextResult.raw.listenerValidating, 0.78);
    assert.equal(singleTextResult.raw.listenerEngaged, 0.88);
    assert.equal(singleTextResult.raw.listenerNonDefensive, 0.85);
    assert.equal(singleTextResult.raw.isInterrupting, 0.05);
  }
});
