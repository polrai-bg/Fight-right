export type PartnerId = 'partner_a' | 'partner_b';
export type PartnerRole = 'speaker' | 'listener';
export type HealthZone = 'green' | 'yellow' | 'red';
export type OrientationMode = 'across' | 'upright';

export type Horseman =
  | 'none'
  | 'criticism'
  | 'contempt'
  | 'defensiveness'
  | 'stonewalling';

export type SpeakerCueKey =
  | 'affirm_keep_going'
  | 'use_i_statement'
  | 'state_positive_need'
  | 'stick_to_one_topic'
  | 'drop_sarcasm_reset'
  | 'take_responsibility'
  | 'offer_repair'
  | 'take_20_min_break';

export type ListenerCueKey =
  | 'affirm_attuned'
  | 'paraphrase_back'
  | 'validate_feelings'
  | 'drop_defenses'
  | 'accept_repair'
  | 'ask_dream_underneath'
  | 'stay_present'
  | 'take_20_min_break';

export interface VoiceSample {
  data: string;
  mimeType: string;
  durationMs: number;
}

export interface PartnerProfile {
  id: PartnerId;
  name: string;
  role: PartnerRole;
  voiceSample?: VoiceSample | null;
}

export interface RawDecisionsOutput {
  attributedSpeaker: 'partner_a' | 'partner_b' | 'both_overlapping' | 'unclear';
  attributedSpeakerConfidence: number;
  isInterrupting: number;

  speakerHealth: number;
  speakerOnTopic: number;
  speakerGentleStartup: number;
  speakerRespectful: number;
  speakerHorseman: Horseman;
  speakerHorsemanConfidence: number;
  speakerRepairAttempt: number;
  speakerCue: SpeakerCueKey;

  listenerHealth: number;
  listenerValidating: number;
  listenerEngaged: number;
  listenerNonDefensive: number;
  listenerCue: ListenerCueKey;

  floodingRisk: number;
  mentionsCoreDream: number;
  conversationZone: 'green_steady' | 'yellow_caution' | 'red_pause';
  conversationZoneConfidence: number;
}

export interface SignalCheck {
  id: string;
  label: string;
  probability: number;
  status: HealthZone;
}

export interface PartnerSnapshot {
  zone: HealthZone;
  healthIndex: number;
  headline: string;
  cue: string;
  horseman: Horseman;
  horsemanAntidote?: string;
  checks: SignalCheck[];
  repairDetected: boolean;
  dreamDetected: boolean;
}

export interface EvaluationTurn {
  id: string;
  timestamp: number;
  source: 'audio' | 'text';
  excerpt?: string;
  activeSpeakerId: PartnerId;
  attributedSpeaker: RawDecisionsOutput['attributedSpeaker'];
  attributedSpeakerConfidence: number;
  overallZone: HealthZone;
  floodingRisk: number;
  suggestBreak: boolean;
  mentionsCoreDream: boolean;
  isInterrupting: boolean;
  speakerRepairAttempt: boolean;
  speakerHorseman: Horseman;
  partnerSnapshots: Record<PartnerId, PartnerSnapshot>;
  latencyMs?: number;
}

export interface SessionSummary {
  id: string;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  topic: string;
  partnerAName: string;
  partnerBName: string;
  totalTurns: number;
  partnerAZoneCounts: Record<HealthZone, number>;
  partnerBZoneCounts: Record<HealthZone, number>;
  repairsOffered: number;
  dreamsSpotted: number;
  horsemenCounts: Record<Exclude<Horseman, 'none'>, number>;
  breaksTaken: number;
}

export const SPEAKER_HEALTH_CRITERIA = [
  'Hostile, contemptuous, mocking, insulting, or full character attack.',
  'Harsh start-up: blaming with "you always/never", sarcasm, or escalating frustration.',
  'Mixed: raises a real issue, but slips into mild blame, defensiveness, or rambling off topic.',
  'Mostly constructive: stays respectful and on one topic, with slight emotional tension.',
  'Gottman ideal: gentle "I" statement, names own feeling, stays on one issue, states a positive need.',
];

export const LISTENER_HEALTH_CRITERIA = [
  'Dismissive, mocking, cutting off, refusing to listen, or stonewalling completely.',
  'Defensive or reactive: interrupts to argue, makes excuses, or shifts blame back.',
  'Passive or guarded: stays quiet without acknowledging feelings or jumping quickly to fix.',
  'Attentive and calm: lets the speaker finish with basic openness and respect.',
  'Gottman ATTUNE ideal: non-defensive, reflects back what was heard, validates feelings, stays warm.',
];

export const FLOODING_RISK_CRITERIA = [
  'Calm baseline: steady pace, open language, low emotional heat.',
  'Mild tension: frustration creeping in, voice or phrasing tightening.',
  'High escalation: blaming, interrupting, defensive spiral, rising adrenaline.',
  'Severely flooded: contempt, shutdown, shouting, or fight-or-flight overwhelmed state; needs a 20-minute break.',
];

export const HORSEMAN_ANTIDOTES: Record<Exclude<Horseman, 'none'>, { label: string; antidote: string; tip: string }> = {
  criticism: {
    label: 'Criticism',
    antidote: 'Gentle Start-Up',
    tip: 'Replace "You always..." with "I feel ___ about ___ and I need ___."',
  },
  contempt: {
    label: 'Contempt',
    antidote: 'Appreciation & Respect',
    tip: 'Drop sarcasm or superiority. Speak as equals and name one thing you respect.',
  },
  defensiveness: {
    label: 'Defensiveness',
    antidote: 'Take Responsibility',
    tip: 'Own even 5% of the situation before explaining your side.',
  },
  stonewalling: {
    label: 'Stonewalling',
    antidote: '20-Minute Self-Soothing',
    tip: 'Say "I need 20 minutes to calm down, and I will come back at ___."',
  },
};

export const SPEAKER_CUE_COPY: Record<SpeakerCueKey, { headline: string; cue: string }> = {
  affirm_keep_going: {
    headline: 'Clear and respectful',
    cue: 'Stay with your own feelings and keep focusing on one issue.',
  },
  use_i_statement: {
    headline: 'Soften into an "I" statement',
    cue: 'Describe what happened and how you felt without judging your partner.',
  },
  state_positive_need: {
    headline: 'Ask for what you do want',
    cue: 'Turn the complaint into one specific, doable request.',
  },
  stick_to_one_topic: {
    headline: 'Narrow to one issue',
    cue: 'Set aside past grievances and focus on this moment.',
  },
  drop_sarcasm_reset: {
    headline: 'Reset with respect',
    cue: 'Pause, drop edge or contempt, and restart the sentence gently.',
  },
  take_responsibility: {
    headline: 'Own a small piece',
    cue: 'Acknowledge your part so defensiveness cannot take over.',
  },
  offer_repair: {
    headline: 'Offer a repair attempt',
    cue: 'Try "Can I say that softer?" or "We are on the same team."',
  },
  take_20_min_break: {
    headline: 'Pause and reset',
    cue: 'Tension is high. Take a 20-minute break with a set return time.',
  },
};

export const LISTENER_CUE_COPY: Record<ListenerCueKey, { headline: string; cue: string }> = {
  affirm_attuned: {
    headline: 'Attuned and open',
    cue: 'Keep listening calmly without planning your rebuttal.',
  },
  paraphrase_back: {
    headline: 'Reflect what you heard',
    cue: 'Try "What I hear you saying is..." and ask if you got it right.',
  },
  validate_feelings: {
    headline: 'Validate their feeling',
    cue: 'Even if you disagree, say "That makes sense from your side."',
  },
  drop_defenses: {
    headline: 'Hold off on defending',
    cue: 'Stay curious for a moment. Your turn to respond comes next.',
  },
  accept_repair: {
    headline: 'Receive the repair',
    cue: 'Meet their olive branch warmly so both nervous systems settle.',
  },
  ask_dream_underneath: {
    headline: 'Ask what matters beneath',
    cue: 'There may be a deeper hope or fear here. Ask gently about it.',
  },
  stay_present: {
    headline: 'Stay in the room',
    cue: 'If you feel yourself shutting down, signal it out loud instead of going silent.',
  },
  take_20_min_break: {
    headline: 'Take a 20-minute break',
    cue: 'Let heart rates drop first. Agree on a clear time to come back.',
  },
};

export const ZONE_META: Record<HealthZone, { label: string; shortLabel: string; description: string }> = {
  green: {
    label: 'Steady',
    shortLabel: 'Healthy',
    description: 'Constructive, calm, and connected',
  },
  yellow: {
    label: 'Caution',
    shortLabel: 'Drifting',
    description: 'Slow down and reach for an antidote',
  },
  red: {
    label: 'Pause',
    shortLabel: 'Heated',
    description: 'Stop, repair, or take a 20-minute break',
  },
};

const REPAIR_THRESHOLD = 0.62;
const DREAM_THRESHOLD = 0.62;
const INTERRUPT_THRESHOLD = 0.62;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function probabilityToZone(prob: number, greenThreshold = 0.65, yellowThreshold = 0.35): HealthZone {
  const p = clamp01(prob);
  if (p >= greenThreshold) return 'green';
  if (p >= yellowThreshold) return 'yellow';
  return 'red';
}

export function computeSpeakerZone(raw: RawDecisionsOutput): HealthZone {
  if (raw.speakerHorseman === 'contempt' && raw.speakerHorsemanConfidence >= 0.55) {
    return 'red';
  }
  if (raw.floodingRisk >= 2.25) {
    return 'red';
  }
  if (raw.speakerHealth < 1.35 || raw.speakerRespectful < 0.35) {
    return 'red';
  }
  if (
    raw.speakerHorseman !== 'none' &&
    raw.speakerHorsemanConfidence >= 0.55 &&
    raw.speakerRepairAttempt < REPAIR_THRESHOLD
  ) {
    return 'yellow';
  }
  if (
    raw.speakerHealth < 2.55 ||
    raw.speakerGentleStartup < 0.55 ||
    raw.speakerOnTopic < 0.5 ||
    raw.speakerRespectful < 0.65 ||
    raw.floodingRisk >= 1.35
  ) {
    return 'yellow';
  }
  return 'green';
}

export function computeListenerZone(raw: RawDecisionsOutput): HealthZone {
  if (raw.floodingRisk >= 2.4) {
    return 'red';
  }
  if (raw.listenerHealth < 1.35 || raw.listenerEngaged < 0.3) {
    return 'red';
  }
  if (raw.isInterrupting >= 0.72) {
    return 'red';
  }
  if (
    raw.listenerHealth < 2.45 ||
    raw.listenerValidating < 0.48 ||
    raw.listenerNonDefensive < 0.52 ||
    raw.isInterrupting >= 0.48 ||
    raw.floodingRisk >= 1.45
  ) {
    return 'yellow';
  }
  return 'green';
}

export function combineOverallZone(
  speakerZone: HealthZone,
  listenerZone: HealthZone,
  raw: RawDecisionsOutput
): HealthZone {
  if (speakerZone === 'red' || listenerZone === 'red' || raw.floodingRisk >= 2.35) {
    return 'red';
  }
  if (
    raw.conversationZone === 'red_pause' &&
    raw.conversationZoneConfidence >= 0.6
  ) {
    return 'red';
  }
  if (speakerZone === 'yellow' || listenerZone === 'yellow' || raw.conversationZone === 'yellow_caution') {
    return 'yellow';
  }
  return 'green';
}

export function resolveEffectiveSpeaker(
  raw: RawDecisionsOutput,
  fallbackSpeakerId: PartnerId,
  hasVoiceSamples: boolean
): PartnerId {
  const minConfidence = hasVoiceSamples ? 0.58 : 0.78;
  if (
    (raw.attributedSpeaker === 'partner_a' || raw.attributedSpeaker === 'partner_b') &&
    raw.attributedSpeakerConfidence >= minConfidence
  ) {
    return raw.attributedSpeaker;
  }
  return fallbackSpeakerId;
}

export function buildEvaluationTurn(params: {
  id: string;
  timestamp: number;
  source: 'audio' | 'text';
  excerpt?: string;
  fallbackSpeakerId: PartnerId;
  hasVoiceSamples: boolean;
  raw: RawDecisionsOutput;
  latencyMs?: number;
}): EvaluationTurn {
  const { id, timestamp, source, excerpt, fallbackSpeakerId, hasVoiceSamples, raw, latencyMs } = params;

  const activeSpeakerId = resolveEffectiveSpeaker(raw, fallbackSpeakerId, hasVoiceSamples);
  const activeListenerId: PartnerId = activeSpeakerId === 'partner_a' ? 'partner_b' : 'partner_a';

  const speakerZone = computeSpeakerZone(raw);
  const listenerZone = computeListenerZone(raw);
  const overallZone = combineOverallZone(speakerZone, listenerZone, raw);
  const suggestBreak = raw.floodingRisk >= 2.1 || (speakerZone === 'red' && listenerZone === 'red');

  const speakerCopy = SPEAKER_CUE_COPY[raw.speakerCue] ?? SPEAKER_CUE_COPY.affirm_keep_going;
  const listenerCopy = LISTENER_CUE_COPY[raw.listenerCue] ?? LISTENER_CUE_COPY.affirm_attuned;

  const activeHorseman =
    raw.speakerHorseman !== 'none' && raw.speakerHorsemanConfidence >= 0.5
      ? raw.speakerHorseman
      : 'none';

  const repairDetected = raw.speakerRepairAttempt >= REPAIR_THRESHOLD;
  const dreamDetected = raw.mentionsCoreDream >= DREAM_THRESHOLD;

  const speakerSnapshot: PartnerSnapshot = {
    zone: speakerZone,
    healthIndex: Math.round(clamp01(raw.speakerHealth / 4) * 100),
    headline:
      speakerZone === 'green' && repairDetected
        ? 'Repair attempt heard'
        : speakerCopy.headline,
    cue:
      speakerZone === 'green' && repairDetected
        ? 'Thank you for turning down the heat and reaching toward connection.'
        : speakerCopy.cue,
    horseman: activeHorseman,
    horsemanAntidote:
      activeHorseman !== 'none' ? HORSEMAN_ANTIDOTES[activeHorseman].antidote : undefined,
    repairDetected,
    dreamDetected,
    checks: [
      {
        id: 'on_topic',
        label: 'On topic',
        probability: clamp01(raw.speakerOnTopic),
        status: probabilityToZone(raw.speakerOnTopic, 0.65, 0.4),
      },
      {
        id: 'gentle_startup',
        label: 'Gentle',
        probability: clamp01(raw.speakerGentleStartup),
        status: probabilityToZone(raw.speakerGentleStartup, 0.65, 0.4),
      },
      {
        id: 'respectful',
        label: 'Respectful',
        probability: clamp01(raw.speakerRespectful),
        status: probabilityToZone(raw.speakerRespectful, 0.7, 0.4),
      },
    ],
  };

  const listenerSnapshot: PartnerSnapshot = {
    zone: listenerZone,
    healthIndex: Math.round(clamp01(raw.listenerHealth / 4) * 100),
    headline: raw.isInterrupting >= 0.65 ? 'Let them finish' : listenerCopy.headline,
    cue:
      raw.isInterrupting >= 0.65
        ? 'Pause and hold your thought until the speaker feels complete.'
        : listenerCopy.cue,
    horseman: 'none',
    repairDetected: false,
    dreamDetected,
    checks: [
      {
        id: 'validating',
        label: 'Validating',
        probability: clamp01(raw.listenerValidating),
        status: probabilityToZone(raw.listenerValidating, 0.6, 0.38),
      },
      {
        id: 'engaged',
        label: 'Present',
        probability: clamp01(raw.listenerEngaged),
        status: probabilityToZone(raw.listenerEngaged, 0.65, 0.38),
      },
      {
        id: 'non_defensive',
        label: 'Open',
        probability: clamp01(raw.listenerNonDefensive),
        status: probabilityToZone(raw.listenerNonDefensive, 0.62, 0.38),
      },
    ],
  };

  return {
    id,
    timestamp,
    source,
    excerpt,
    activeSpeakerId,
    attributedSpeaker: raw.attributedSpeaker,
    attributedSpeakerConfidence: raw.attributedSpeakerConfidence,
    overallZone,
    floodingRisk: raw.floodingRisk,
    suggestBreak,
    mentionsCoreDream: dreamDetected,
    isInterrupting: raw.isInterrupting >= INTERRUPT_THRESHOLD,
    speakerRepairAttempt: repairDetected,
    speakerHorseman: activeHorseman,
    partnerSnapshots: {
      [activeSpeakerId]: speakerSnapshot,
      [activeListenerId]: listenerSnapshot,
    } as Record<PartnerId, PartnerSnapshot>,
    latencyMs,
  };
}

export function createInitialSnapshot(role: PartnerRole): PartnerSnapshot {
  if (role === 'speaker') {
    return {
      zone: 'green',
      healthIndex: 100,
      headline: 'Ready to begin softly',
      cue: 'Start with "I feel ___ about ___ and I would appreciate ___."',
      horseman: 'none',
      repairDetected: false,
      dreamDetected: false,
      checks: [
        { id: 'on_topic', label: 'On topic', probability: 1, status: 'green' },
        { id: 'gentle_startup', label: 'Gentle', probability: 1, status: 'green' },
        { id: 'respectful', label: 'Respectful', probability: 1, status: 'green' },
      ],
    };
  }
  return {
    zone: 'green',
    healthIndex: 100,
    headline: 'Ready to listen',
    cue: 'Set aside fixing or defending. Listen to understand first.',
    horseman: 'none',
    repairDetected: false,
    dreamDetected: false,
    checks: [
      { id: 'validating', label: 'Validating', probability: 1, status: 'green' },
      { id: 'engaged', label: 'Present', probability: 1, status: 'green' },
      { id: 'non_defensive', label: 'Open', probability: 1, status: 'green' },
    ],
  };
}

export function summarizeSession(params: {
  id: string;
  startedAt: number;
  endedAt: number;
  topic: string;
  partnerAName: string;
  partnerBName: string;
  turns: EvaluationTurn[];
  breaksTaken: number;
}): SessionSummary {
  const { id, startedAt, endedAt, topic, partnerAName, partnerBName, turns, breaksTaken } = params;
  const partnerAZoneCounts: Record<HealthZone, number> = { green: 0, yellow: 0, red: 0 };
  const partnerBZoneCounts: Record<HealthZone, number> = { green: 0, yellow: 0, red: 0 };
  const horsemenCounts: Record<Exclude<Horseman, 'none'>, number> = {
    criticism: 0,
    contempt: 0,
    defensiveness: 0,
    stonewalling: 0,
  };
  let repairsOffered = 0;
  let dreamsSpotted = 0;

  for (const turn of turns) {
    partnerAZoneCounts[turn.partnerSnapshots.partner_a.zone] += 1;
    partnerBZoneCounts[turn.partnerSnapshots.partner_b.zone] += 1;
    if (turn.speakerRepairAttempt) repairsOffered += 1;
    if (turn.mentionsCoreDream) dreamsSpotted += 1;
    if (turn.speakerHorseman !== 'none') {
      horsemenCounts[turn.speakerHorseman] += 1;
    }
  }

  return {
    id,
    startedAt,
    endedAt,
    durationSec: Math.max(0, Math.round((endedAt - startedAt) / 1000)),
    topic: topic.trim() || 'Open check-in',
    partnerAName: partnerAName.trim() || 'Partner A',
    partnerBName: partnerBName.trim() || 'Partner B',
    totalTurns: turns.length,
    partnerAZoneCounts,
    partnerBZoneCounts,
    repairsOffered,
    dreamsSpotted,
    horsemenCounts,
    breaksTaken,
  };
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function isZoneCounts(value: unknown): value is Record<HealthZone, number> {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.green === 'number' &&
    typeof v.yellow === 'number' &&
    typeof v.red === 'number'
  );
}

export function isSessionSummary(value: unknown): value is SessionSummary {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  const horsemen = v.horsemenCounts as Record<string, unknown> | undefined;
  return (
    typeof v.id === 'string' &&
    typeof v.startedAt === 'number' &&
    typeof v.endedAt === 'number' &&
    typeof v.durationSec === 'number' &&
    typeof v.topic === 'string' &&
    typeof v.partnerAName === 'string' &&
    typeof v.partnerBName === 'string' &&
    typeof v.totalTurns === 'number' &&
    typeof v.repairsOffered === 'number' &&
    typeof v.dreamsSpotted === 'number' &&
    typeof v.breaksTaken === 'number' &&
    isZoneCounts(v.partnerAZoneCounts) &&
    isZoneCounts(v.partnerBZoneCounts) &&
    Boolean(horsemen && typeof horsemen === 'object') &&
    typeof horsemen?.criticism === 'number' &&
    typeof horsemen?.contempt === 'number' &&
    typeof horsemen?.defensiveness === 'number' &&
    typeof horsemen?.stonewalling === 'number'
  );
}
