import type { Horseman } from './gottman';

export interface PracticeScenario {
  id: string;
  label: string;
  tone: 'healthy' | 'warning' | 'heated' | 'repair';
  speaker: 'partner_a' | 'partner_b';
  text: string;
}

export const PRACTICE_SCENARIOS: PracticeScenario[] = [
  {
    id: 'gentle-startup',
    label: 'Gentle Start-Up',
    tone: 'healthy',
    speaker: 'partner_a',
    text: 'I felt stressed when the kitchen was left full tonight because I wanted to relax together. Could we spend 15 minutes tidying up side by side?',
  },
  {
    id: 'harsh-criticism',
    label: 'Criticism & Blame',
    tone: 'warning',
    speaker: 'partner_a',
    text: 'You never help around here unless I beg you, and honestly you only seem to care about your own schedule.',
  },
  {
    id: 'contempt-spike',
    label: 'Contempt / Escalation',
    tone: 'heated',
    speaker: 'partner_a',
    text: 'Oh brilliant, another lecture from the world expert who can’t even remember to pay a bill on time. You’re completely hopeless.',
  },
  {
    id: 'repair-attempt',
    label: 'Repair Attempt',
    tone: 'repair',
    speaker: 'partner_b',
    text: 'Whoa, I just got really sharp there and I am sorry. Can we slow down and restart? I actually care a lot about making tonight feel calm for both of us.',
  },
];

export const REPAIR_PHRASES: Array<{ category: string; phrases: string[] }> = [
  {
    category: 'Slow down the heat',
    phrases: [
      'Can we take a breath and start that sentence over?',
      'I am getting too heated to listen well right now.',
      'Please say that a little softer so I can really hear you.',
    ],
  },
  {
    category: 'Take responsibility',
    phrases: [
      'You make a fair point. I see my part in this.',
      'I am sorry I interrupted you. Go ahead, I am listening.',
      'That came out harsher than I meant it.',
    ],
  },
  {
    category: 'Remind each other you are a team',
    phrases: [
      'I love you, and we are on the same team here.',
      'Let’s step back—we both want the same thing underneath.',
      'I need a 20-minute break to calm down, and I will come back at the top of the hour.',
    ],
  },
];

export const GENTLE_STARTUP_EXAMPLES = [
  {
    harsh: 'You never listen to me when I talk about work. You’re always on your phone.',
    gentle: 'I felt lonely when we didn’t talk after work tonight. I’d really appreciate 15 minutes with phones away to catch up.',
  },
  {
    harsh: 'Why are you so irresponsible with money? You just spend without thinking.',
    gentle: 'I feel anxious looking at our credit card balance this week. Could we review next month’s budget together on Sunday?',
  },
  {
    harsh: 'You always leave everything to me with the kids. You don’t care how exhausted I am.',
    gentle: 'I’m feeling really drained by bedtime lately. It would help so much if we could alternate nights reading stories.',
  },
];

export const FOUR_HORSEMEN_GUIDE: Array<{
  key: Exclude<Horseman, 'none'>;
  name: string;
  signal: string;
  antidote: string;
  howTo: string;
}> = [
  {
    key: 'criticism',
    name: 'Criticism',
    signal: 'Attacking your partner’s character ("You always..." or "You never...") instead of describing one moment.',
    antidote: 'Gentle Start-Up',
    howTo: 'Speak from "I" about one specific event, name your emotion, and ask for a clear positive need.',
  },
  {
    key: 'contempt',
    name: 'Contempt',
    signal: 'Sarcasm, eye-rolling, mockery, insults, or treating your partner as beneath you. The strongest predictor of disconnect.',
    antidote: 'Culture of Appreciation',
    howTo: 'Pause immediately, drop superiority, and speak with basic dignity and respect.',
  },
  {
    key: 'defensiveness',
    name: 'Defensiveness',
    signal: 'Self-protecting with excuses, counter-complaints, or playing the innocent victim.',
    antidote: 'Take Responsibility',
    howTo: 'Accept even a small part of the complaint ("You’re right, I did forget to text") before sharing your side.',
  },
  {
    key: 'stonewalling',
    name: 'Stonewalling',
    signal: 'Withdrawing, shutting down, staring away, or going silent when overwhelmed (flooded).',
    antidote: 'Physiological Self-Soothing',
    howTo: 'Name that you are flooded, agree on a return time, and take at least a 20-minute calming break.',
  },
];

export const ATTUNE_STEPS = [
  { letter: 'A', title: 'Awareness', detail: 'Notice the emotion underneath your partner’s words.' },
  { letter: 'T', title: 'Turning Toward', detail: 'Give full attention instead of multitasking or pulling away.' },
  { letter: 'T', title: 'Tolerance', detail: 'Accept that two valid realities can exist in the same room.' },
  { letter: 'U', title: 'Understanding', detail: 'Ask curious questions to grasp the story behind their reaction.' },
  { letter: 'N', title: 'Non-Defensive Listening', detail: 'Hear their pain without rushing to rebut or defend.' },
  { letter: 'E', title: 'Empathy', detail: 'Validate why their feelings make sense from their perspective.' },
];

export const SUGGESTED_TOPICS = [
  'Sharing household load',
  'Money & priorities',
  'Making time to connect',
  'Communication & tone',
  'Family & boundaries',
  'Upcoming decision',
];
