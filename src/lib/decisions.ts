import type { Decisions } from '@google/genai';
import {
  FLOODING_RISK_CRITERIA,
  LISTENER_HEALTH_CRITERIA,
  SPEAKER_HEALTH_CRITERIA,
  type Horseman,
  type PartnerId,
  type RawDecisionsOutput,
} from './gottman.ts';

export type DecisionsInputBlock =
  | { type: 'text'; text: string }
  | { type: 'audio'; data: string; mime_type: string };

export interface RecentTurnContext {
  speakerName: string;
  role: 'speaker' | 'listener';
  zone: string;
  headline: string;
  horseman?: Horseman;
  repairDetected?: boolean;
  excerpt?: string;
}

export interface VoiceSampleInput {
  data: string;
  mimeType: string;
}

export type AttributedSpeakerChoice = 'partner_a' | 'partner_b' | 'both_overlapping' | 'unclear';
export type ConversationZoneChoice = 'green_steady' | 'yellow_caution' | 'red_pause';

export type ParsedDecisionsResult =
  | { skipped: true; reason: 'unclear_audio' }
  | { skipped: false; raw: RawDecisionsOutput };

export const HORSEMAN_VALUES: readonly Horseman[] = [
  'none',
  'criticism',
  'contempt',
  'defensiveness',
  'stonewalling',
];

export const ATTRIBUTED_SPEAKER_VALUES: readonly AttributedSpeakerChoice[] = [
  'partner_a',
  'partner_b',
  'both_overlapping',
  'unclear',
];

export const CONVERSATION_ZONE_VALUES: readonly ConversationZoneChoice[] = [
  'green_steady',
  'yellow_caution',
  'red_pause',
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isMultiSpeakerText(
  text: string,
  partnerAName: string,
  partnerBName: string
): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return false;

  const aNorm = partnerAName.trim().toLowerCase();
  const bNorm = partnerBName.trim().toLowerCase();

  const labelPatterns: Array<{ id: string; regex: RegExp }> = [
    { id: 'speaker', regex: /^speaker\s*:/i },
    { id: 'listener', regex: /^listener\s*:/i },
    { id: 'partner_a', regex: /^(?:partner[\s_-]*a|a)\s*:/i },
    { id: 'partner_b', regex: /^(?:partner[\s_-]*b|b)\s*:/i },
  ];

  if (aNorm && aNorm !== 'partner a') {
    labelPatterns.unshift({
      id: 'partner_a',
      regex: new RegExp(`^${escapeRegExp(aNorm)}\\s*:`, 'i'),
    });
  }
  if (bNorm && bNorm !== 'partner b') {
    labelPatterns.unshift({
      id: 'partner_b',
      regex: new RegExp(`^${escapeRegExp(bNorm)}\\s*:`, 'i'),
    });
  }

  const foundSpeakers = new Set<string>();
  for (const line of lines) {
    for (const pattern of labelPatterns) {
      if (pattern.regex.test(line)) {
        foundSpeakers.add(pattern.id);
        break;
      }
    }
    if (foundSpeakers.size >= 2) {
      return true;
    }
  }
  return false;
}

export function buildEvaluationInput(params: {
  partnerAName: string;
  partnerBName: string;
  fallbackSpeakerId: PartnerId;
  topic: string;
  activeCardPrompt?: string;
  text?: string;
  audio?: VoiceSampleInput | null;
  voiceSamples?: {
    partner_a?: VoiceSampleInput | null;
    partner_b?: VoiceSampleInput | null;
  };
  recentContext?: RecentTurnContext[];
}): { inputBlocks: DecisionsInputBlock[]; hasAudio: boolean; hasVoiceSamples: boolean } {
  const {
    partnerAName,
    partnerBName,
    fallbackSpeakerId,
    topic,
    activeCardPrompt,
    text,
    audio,
    voiceSamples,
    recentContext,
  } = params;

  const hasAudio = Boolean(audio?.data);
  const sampleA = voiceSamples?.partner_a;
  const sampleB = voiceSamples?.partner_b;
  const hasVoiceSamples = Boolean(hasAudio && sampleA?.data && sampleB?.data);

  const assignedSpeaker = fallbackSpeakerId === 'partner_a' ? partnerAName : partnerBName;
  const assignedListener = fallbackSpeakerId === 'partner_a' ? partnerBName : partnerAName;

  const compactTurns = (recentContext ?? []).slice(-4).map((c) => {
    const tags: string[] = [c.zone];
    if (c.horseman && c.horseman !== 'none') tags.push(c.horseman);
    if (c.repairDetected) tags.push('repair');
    const excerpt = c.excerpt ? ` "${String(c.excerpt).slice(0, 120)}"` : '';
    return `- ${c.speakerName} [${tags.join(', ')}] ${c.headline}${excerpt}`;
  });

  const contextPayload: Record<string, unknown> = {
    topic,
    ...(activeCardPrompt ? { card_prompt: activeCardPrompt } : {}),
    partner_a: partnerAName,
    partner_b: partnerBName,
    assigned_speaker: assignedSpeaker,
    assigned_listener: assignedListener,
    has_voice_samples: hasVoiceSamples,
    ...(compactTurns.length > 0 ? { recent_turns: compactTurns } : {}),
  };

  const rubricHeader = hasAudio
    ? 'Evaluate this couples turn using the Gottman Fight Right Speaker-Listener method. Assess vocal prosody (sarcasm, volume, tension, overlap) and spoken words together. Never penalize a quiet Listener for the Speaker’s harsh tone.\n'
    : 'Evaluate this couples turn using the Gottman Fight Right Speaker-Listener method. Assess only observable text cues; never penalize a silent Listener for the Speaker’s harsh tone.\n';

  const inputBlocks: DecisionsInputBlock[] = [
    {
      type: 'text',
      text: rubricHeader + JSON.stringify(contextPayload) + '\n',
    },
  ];

  if (hasVoiceSamples && sampleA && sampleB) {
    inputBlocks.push({
      type: 'text',
      text: `Ref voice partner_a (${partnerAName}):\n`,
    });
    inputBlocks.push({ type: 'audio', data: sampleA.data, mime_type: sampleA.mimeType });
    inputBlocks.push({
      type: 'text',
      text: `\nRef voice partner_b (${partnerBName}):\n`,
    });
    inputBlocks.push({ type: 'audio', data: sampleB.data, mime_type: sampleB.mimeType });
  }

  if (hasAudio && audio) {
    inputBlocks.push({
      type: 'text',
      text: '\nCurrent audio turn:\n',
    });
    inputBlocks.push({ type: 'audio', data: audio.data, mime_type: audio.mimeType });
  }

  if (text) {
    inputBlocks.push({
      type: 'text',
      text: `\nCurrent text from ${assignedSpeaker}:\n` + JSON.stringify({ utterance: text }),
    });
  }

  return { inputBlocks, hasAudio, hasVoiceSamples };
}

export function buildDecisionQuestions(params: {
  hasAudio: boolean;
  isDialogueText: boolean;
  partnerAName: string;
  partnerBName: string;
}): Record<string, Decisions.Question> {
  const { hasAudio, isDialogueText, partnerAName, partnerBName } = params;

  const questions: Record<string, Decisions.Question> = {
    speaker_health: {
      type: 'score',
      instructions:
        'Rate the Speaker’s Fight Right quality (gentle start-up, "I" statements, one topic, respect, positive need).',
      criteria: SPEAKER_HEALTH_CRITERIA,
    },
    speaker_on_topic: {
      type: 'noul',
      instructions:
        'Is the Speaker focused on one current issue rather than stacking unrelated past grievances?',
      criteria: {
        true_description: 'One concrete current issue or moment.',
        false_description: 'Multiple old grievances, generalizations, or unrelated complaints.',
      },
    },
    speaker_gentle_startup: {
      type: 'noul',
      instructions:
        'Does the Speaker use a gentle start-up ("I" statement, feelings, doable need) without blame?',
      criteria: {
        true_description: 'Soft, non-blaming phrasing or concrete request.',
        false_description: 'Harsh blame, accusations, or "you always/never".',
      },
    },
    speaker_respectful: {
      type: 'noul',
      instructions:
        'Is the Speaker respectful in words and tone (free of contempt, sarcasm, mockery, or insults)?',
      criteria: {
        true_description: 'Calm, respectful, or earnestly vulnerable.',
        false_description: 'Sarcastic, mocking, condescending, insulting, or hostile.',
      },
    },
    speaker_horseman: {
      type: 'choice',
      instructions: 'Which Gottman Four Horseman is most present in the Speaker’s turn?',
      criteria: {
        none: 'Constructive, vulnerable, or neutral speech; none present.',
        criticism: 'Character attack ("you always/never", "you are selfish").',
        contempt: 'Sarcasm, mockery, insults, condescension, or moral superiority.',
        defensiveness: 'Excuses, counter-blame, or innocent-victim deflection.',
        stonewalling: 'Shutting down, flat monosyllables, refusing to engage, or walking off.',
      },
    },
    speaker_repair_attempt: {
      type: 'noul',
      instructions:
        'Does the Speaker offer a repair attempt (apology for tone, restart, teamwork, or ownership)?',
      criteria: {
        true_description: 'Active olive branch lowering tension or owning a piece.',
        false_description: 'No repair; ordinary complaint, neutral turn, or escalation.',
      },
    },
    flooding_risk: {
      type: 'score',
      instructions: 'Assess physiological flooding (fight-or-flight escalation) in this moment.',
      criteria: FLOODING_RISK_CRITERIA,
    },
    mentions_core_dream: {
      type: 'noul',
      instructions:
        'Does this turn surface a deeper value, fear, longing, or life dream beneath the conflict?',
      criteria: {
        true_description: 'Names why it matters (safety, belonging, autonomy, fairness, rest, connection).',
        false_description: 'Purely logistical, surface attack, or brief remark.',
      },
    },
    conversation_zone: {
      type: 'choice',
      instructions: 'Classify the momentary health zone of this turn.',
      criteria: {
        green_steady: 'Respectful, constructive, calm, or genuine repair.',
        yellow_caution: 'Tension, criticism, defensiveness, or drifting off topic.',
        red_pause: 'Contempt, insults, hostility, severe escalation, or flooding.',
      },
    },
  };

  if (hasAudio) {
    questions.attributed_speaker = {
      type: 'choice',
      instructions:
        'Which partner is predominantly speaking? Match reference voices when provided. Classify silence, ambient noise, coughs, or non-speech as unclear.',
      criteria: {
        partner_a: `Predominantly ${partnerAName} (partner_a) speaking.`,
        partner_b: `Predominantly ${partnerBName} (partner_b) speaking.`,
        both_overlapping: 'Both partners talking over or interrupting each other simultaneously.',
        unclear: 'Silence, ambient noise, coughs, music, or non-speech sounds.',
      },
    };
    questions.is_interrupting = {
      type: 'noul',
      instructions:
        'Does the audio show overlapping voices, cutting off, or interrupting mid-thought?',
      criteria: {
        true_description: 'Clear interruption, talking over, or cutting off.',
        false_description: 'Single speaker or respectful pause.',
      },
    };
  }

  if (hasAudio || isDialogueText) {
    questions.listener_health = {
      type: 'score',
      instructions:
        'Rate ONLY observable Listener behavior. If the Listener is silent while the Speaker talks calmly, score 3 (calm space-holding) and never penalize the Listener for the Speaker’s tone.',
      criteria: LISTENER_HEALTH_CRITERIA,
    };
    questions.listener_validating = {
      type: 'noul',
      instructions:
        'Observable Listener only: receptive/validating or holding open silence rather than dismissing?',
      criteria: {
        true_description: 'Open receptive silence, validation, or paraphrasing.',
        false_description: 'Dismissing, scoffing, contradicting, or invalidating feelings.',
      },
    };
    questions.listener_engaged = {
      type: 'noul',
      instructions:
        'Observable Listener only: emotionally present rather than stonewalling or checking out?',
      criteria: {
        true_description: 'Present and willing to hear the Speaker out.',
        false_description: 'Cold shutdown, stonewalling, or refusing to participate.',
      },
    };
    questions.listener_non_defensive = {
      type: 'noul',
      instructions:
        'Observable Listener only: non-defensive rather than interrupting to argue or counter-blame?',
      criteria: {
        true_description: 'No defensive interruption, excuses, or counter-blame observed.',
        false_description: 'Defensive pushback, arguing, interrupting, or counter-accusations.',
      },
    };
  }

  return questions;
}

function clampProb(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.max(0, Math.min(1, value));
}

function extractProbabilities<T extends string>(
  rawProbs: unknown,
  allowed?: readonly T[]
): Partial<Record<T, number>> | undefined {
  if (!rawProbs || typeof rawProbs !== 'object') return undefined;
  const source = rawProbs as Record<string, unknown>;
  const out: Partial<Record<T, number>> = {};
  let hasAny = false;

  if (allowed) {
    for (const key of allowed) {
      const p = clampProb(source[key]);
      if (p !== undefined) {
        out[key] = p;
        hasAny = true;
      }
    }
  } else {
    for (const [key, val] of Object.entries(source)) {
      const p = clampProb(val);
      if (p !== undefined) {
        out[key as T] = p;
        hasAny = true;
      }
    }
  }
  return hasAny ? out : undefined;
}

export function asNoul(answer: unknown, fallback = 0.5): number {
  if (
    answer &&
    typeof answer === 'object' &&
    'type' in answer &&
    (answer as { type: string }).type === 'noul' &&
    'noul' in answer
  ) {
    const p = clampProb((answer as { noul: unknown }).noul);
    if (p !== undefined) return p;
  }
  return fallback;
}

export function asScore(
  answer: unknown,
  fallback = 2
): {
  score: number;
  confidence: number;
  probabilities?: Partial<Record<string, number>>;
} {
  if (
    answer &&
    typeof answer === 'object' &&
    'type' in answer &&
    (answer as { type: string }).type === 'score' &&
    'score' in answer &&
    typeof (answer as { score: unknown }).score === 'number' &&
    Number.isFinite((answer as { score: number }).score)
  ) {
    const a = answer as { score: number; confidence?: unknown; probabilities?: unknown };
    return {
      score: a.score,
      confidence: clampProb(a.confidence) ?? 0.5,
      probabilities: extractProbabilities<string>(a.probabilities),
    };
  }
  return { score: fallback, confidence: 0 };
}

export function asChoice<T extends string>(
  answer: unknown,
  allowed: readonly T[],
  fallback: T
): {
  choice: T;
  confidence: number;
  probabilities?: Partial<Record<T, number>>;
} {
  if (
    answer &&
    typeof answer === 'object' &&
    'type' in answer &&
    (answer as { type: string }).type === 'choice' &&
    'choice' in answer &&
    typeof (answer as { choice: unknown }).choice === 'string'
  ) {
    const a = answer as { choice: string; confidence?: unknown; probabilities?: unknown };
    const probabilities = extractProbabilities<T>(a.probabilities, allowed);
    const c = a.choice as T;
    if (allowed.includes(c)) {
      return {
        choice: c,
        confidence: clampProb(a.confidence) ?? 0.5,
        probabilities,
      };
    }
    return { choice: fallback, confidence: 0, probabilities };
  }
  return { choice: fallback, confidence: 0 };
}

export function parseDecisionsAnswers(
  answers: Record<string, unknown>,
  options: {
    fallbackSpeakerId: PartnerId;
    hasAudio: boolean;
    hasText: boolean;
    isDialogueText: boolean;
  }
): ParsedDecisionsResult {
  const { fallbackSpeakerId, hasAudio, hasText, isDialogueText } = options;

  const attributed = hasAudio
    ? asChoice(answers.attributed_speaker, ATTRIBUTED_SPEAKER_VALUES, fallbackSpeakerId)
    : { choice: fallbackSpeakerId, confidence: 1, probabilities: undefined };

  if (hasAudio && !hasText) {
    const unclearProb = attributed.probabilities?.unclear ?? attributed.confidence;
    const overlapProb = attributed.probabilities?.both_overlapping ?? 0;
    if (attributed.choice === 'unclear' && unclearProb >= 0.58 && overlapProb < 0.35) {
      return { skipped: true, reason: 'unclear_audio' };
    }
  }

  const horseman = asChoice(answers.speaker_horseman, HORSEMAN_VALUES, 'none');
  const zone = asChoice(answers.conversation_zone, CONVERSATION_ZONE_VALUES, 'green_steady');
  const speakerHealth = asScore(answers.speaker_health, 3);
  const floodingRisk = asScore(answers.flooding_risk, 0.4);

  const hasListenerQuestions = hasAudio || isDialogueText;
  const listenerHealth = hasListenerQuestions ? asScore(answers.listener_health, 3.2) : { score: 3.2 };

  const overlapProb = attributed.probabilities?.both_overlapping ?? 0;
  const isInterrupting = hasAudio
    ? Math.max(asNoul(answers.is_interrupting, 0.05), overlapProb)
    : 0.05;

  const floodingProbs: Partial<Record<'0' | '1' | '2' | '3', number>> | undefined =
    floodingRisk.probabilities
      ? {
          ...(floodingRisk.probabilities['0'] !== undefined
            ? { '0': floodingRisk.probabilities['0'] }
            : {}),
          ...(floodingRisk.probabilities['1'] !== undefined
            ? { '1': floodingRisk.probabilities['1'] }
            : {}),
          ...(floodingRisk.probabilities['2'] !== undefined
            ? { '2': floodingRisk.probabilities['2'] }
            : {}),
          ...(floodingRisk.probabilities['3'] !== undefined
            ? { '3': floodingRisk.probabilities['3'] }
            : {}),
        }
      : undefined;

  return {
    skipped: false,
    raw: {
      attributedSpeaker: attributed.choice,
      attributedSpeakerConfidence: attributed.confidence,
      attributedSpeakerProbabilities: attributed.probabilities,
      isInterrupting,

      speakerHealth: speakerHealth.score,
      speakerOnTopic: asNoul(answers.speaker_on_topic, 0.75),
      speakerGentleStartup: asNoul(answers.speaker_gentle_startup, 0.75),
      speakerRespectful: asNoul(answers.speaker_respectful, 0.85),
      speakerHorseman: horseman.choice,
      speakerHorsemanConfidence: horseman.confidence,
      speakerHorsemanProbabilities: horseman.probabilities,
      speakerRepairAttempt: asNoul(answers.speaker_repair_attempt, 0.05),

      listenerHealth: listenerHealth.score,
      listenerValidating: hasListenerQuestions ? asNoul(answers.listener_validating, 0.78) : 0.78,
      listenerEngaged: hasListenerQuestions ? asNoul(answers.listener_engaged, 0.88) : 0.88,
      listenerNonDefensive: hasListenerQuestions
        ? asNoul(answers.listener_non_defensive, 0.85)
        : 0.85,

      floodingRisk: floodingRisk.score,
      floodingRiskProbabilities: floodingProbs,
      mentionsCoreDream: asNoul(answers.mentions_core_dream, 0.1),
      conversationZone: zone.choice,
      conversationZoneConfidence: zone.confidence,
      conversationZoneProbabilities: zone.probabilities,
    },
  };
}
