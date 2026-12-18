import type {
  DailyLog,
  LifeAreaId,
  PlannerState,
} from '../types/planner';

export const DAILY_QUOTES: Array<{ text: string; author: string }> = [
  {
    text: '2027 is built in the quiet minutes you keep promises to yourself.',
    author: "Just Dish's Journal",
  },
  {
    text: 'Small, gentle rhythms repeated daily outlast bursts of perfection.',
    author: 'Arielle Vance',
  },
  {
    text: 'Protect your sleep, hydrate early, and let focus follow your energy.',
    author: "Just Dish's Wellness",
  },
  {
    text: 'Consistency is simply choosing your future self before the day gets loud.',
    author: 'Maya Lin',
  },
  {
    text: 'Every page read and every glass of water is a vote for the life you want in 2027.',
    author: "Just Dish's Journal",
  },
  {
    text: 'Rest is not a detour from your goals; it is the runway that lifts them.',
    author: 'Dr. Elena Park',
  },
  {
    text: 'Clarity comes from taking one thoughtful block of action today.',
    author: "Just Dish's Studio",
  },
  {
    text: 'Design your mornings with tenderness and your weeks with intention.',
    author: "Just Dish's Journal",
  },
];

export const LIFE_AREA_META: Record<
  LifeAreaId,
  { label: string; color: string; description: string }
> = {
  body: {
    label: 'Body',
    color: '#FF7AB8',
    description: 'Sleep, hydration, movement, nourishment & vitality.',
  },
  mind: {
    label: 'Mind',
    color: '#C4B5FD',
    description: 'Calm focus, mindfulness, journaling & mental clarity.',
  },
  money: {
    label: 'Money',
    color: '#FDE047',
    description: 'Savings habits, mindful spending & financial peace.',
  },
  love: {
    label: 'Love',
    color: '#FB7185',
    description: 'Warmth, presence, romance & heartfelt connection.',
  },
  family: {
    label: 'Family',
    color: '#FDBA74',
    description: 'Shared rituals, calls home & caring for loved ones.',
  },
  work: {
    label: 'Work',
    color: '#67E8F9',
    description: 'Deep craft, career milestones & creative momentum.',
  },
  growth: {
    label: 'Growth',
    color: '#86EFAC',
    description: 'Reading, study sprints, curiosity & lifelong learning.',
  },
};

export function createEmptyDailyLog(
  dateKey: string,
  defaultBook = ''
): DailyLog {
  return {
    date: dateKey,
    top3: ['', '', ''],
    todos: [],
    waterMl: 0,
    waterUndoStack: [],
    meals: [],
    sugarFreeDay: false,
    supplementsTakenIds: [],
    steps: 0,
    readingPages: 0,
    readingBook: defaultBook,
    sleep: null,
    windDownDoneIds: [],
  };
}

export function createSeedState(_anchorDate: Date = new Date()): PlannerState {
  return {
    schemaVersion: 1,
    profile: {
      name: 'Dish',
      theme: 'magenta-bloom',
      dailyWaterGoalMl: 2000,
      dailyStepsGoal: 8000,
      dailyReadingGoalPages: 20,
      sleepGoalHours: 8,
      targetBedtime: '23:00',
      targetWakeTime: '07:00',
      dreamYear: 2027,
      visionStatement: '',
    },
    dailyLogs: {},
    supplements: [],
    windDownChecklist: [],
    events: [],
    habits: [],
    studySubjects: [],
    studySessions: [],
    goals2027: [],
    notes: [],
    medals: [
      {
        id: 'medal-water',
        title: 'Aqua Glow',
        description: 'Hit your daily water goal 3 days in a row',
        icon: '💧',
        tier: 'silver',
        ruleKey: 'water_goal_3d',
      },
      {
        id: 'medal-sugar',
        title: 'Pure Radiance',
        description: 'Maintain a 5+ day sugar-free streak',
        icon: '🍓',
        tier: 'gold',
        ruleKey: 'sugar_free_5d',
      },
      {
        id: 'medal-habit',
        title: '7-Day Rhythm',
        description: 'Build a 7-day streak on any daily habit',
        icon: '🔥',
        tier: 'gold',
        ruleKey: 'habit_streak_7d',
      },
      {
        id: 'medal-sleep',
        title: 'Moonlit Rest',
        description: 'Score 80%+ on weekly sleep consistency',
        icon: '🌙',
        tier: 'platinum',
        ruleKey: 'sleep_consistency_80',
      },
      {
        id: 'medal-study',
        title: 'Deep Scholar',
        description: 'Log 5+ study hours in the current week',
        icon: '📚',
        tier: 'silver',
        ruleKey: 'study_5h_week',
      },
      {
        id: 'medal-read',
        title: 'Page Turner',
        description: 'Read 100+ pages across logged days',
        icon: '📖',
        tier: 'bronze',
        ruleKey: 'reading_100p',
      },
      {
        id: 'medal-goal',
        title: '2027 Trailblazer',
        description: 'Complete your first 2027 Dream Goal',
        icon: '🏆',
        tier: 'gold',
        ruleKey: 'goal_2027_first',
      },
      {
        id: 'medal-steps',
        title: '50K Strider',
        description: 'Walk 50,000+ steps in the last 7 days',
        icon: '👟',
        tier: 'platinum',
        ruleKey: 'steps_50k_week',
      },
    ],
    quoteIndex: 0,
  };
}
