import type {
  DailyLog,
  LifeAreaId,
  PlannerState,
  SleepQuality,
} from '../types/planner';
import { addDaysKey, toLocalDateKey } from '../utils/date';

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
  defaultBook = 'Atomic Habits'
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

function buildWaterStack(totalMl: number): number[] {
  const stack: number[] = [];
  let remaining = totalMl;
  while (remaining >= 500) {
    stack.push(500);
    remaining -= 500;
  }
  while (remaining >= 250) {
    stack.push(250);
    remaining -= 250;
  }
  if (remaining > 0) {
    stack.push(remaining);
  }
  return stack;
}

export function createSeedState(anchorDate: Date = new Date()): PlannerState {
  const todayKey = toLocalDateKey(anchorDate);
  const startKey = addDaysKey(anchorDate, -14);

  const pastSleepProfiles: Array<{
    hours: number;
    quality: SleepQuality;
    bedtime: string;
    wakeTime: string;
  }> = [
    { hours: 6.0, quality: 'fair', bedtime: '00:15', wakeTime: '06:15' },
    { hours: 7.5, quality: 'good', bedtime: '23:00', wakeTime: '06:30' },
    { hours: 8.25, quality: 'great', bedtime: '22:35', wakeTime: '06:50' },
    { hours: 5.5, quality: 'poor', bedtime: '00:50', wakeTime: '06:20' },
    { hours: 7.0, quality: 'fair', bedtime: '23:25', wakeTime: '06:25' },
    { hours: 8.0, quality: 'great', bedtime: '22:45', wakeTime: '06:45' },
    { hours: 7.75, quality: 'good', bedtime: '22:55', wakeTime: '06:40' },
    { hours: 8.5, quality: 'great', bedtime: '22:30', wakeTime: '07:00' },
    { hours: 6.5, quality: 'fair', bedtime: '23:50', wakeTime: '06:20' },
    { hours: 7.5, quality: 'good', bedtime: '23:00', wakeTime: '06:30' },
    { hours: 8.0, quality: 'great', bedtime: '22:40', wakeTime: '06:40' },
    { hours: 7.25, quality: 'good', bedtime: '23:10', wakeTime: '06:25' },
    { hours: 8.25, quality: 'great', bedtime: '22:45', wakeTime: '07:00' },
    { hours: 7.75, quality: 'good', bedtime: '22:50', wakeTime: '06:35' },
  ];

  const pastWater = [
    1500, 1750, 2000, 1250, 1750, 2250, 2000, 1500, 2000, 2000, 1750, 2250,
    2000, 2250,
  ];
  const pastSteps = [
    5400, 7200, 8900, 4800, 6900, 9400, 8200, 6100, 8700, 10500, 7800, 9100,
    8450, 9600,
  ];
  const pastReading = [
    10, 15, 22, 6, 14, 24, 18, 12, 20, 28, 16, 22, 18, 25,
  ];

  const dailyLogs: Record<string, DailyLog> = {};

  for (let offset = -14; offset <= -1; offset += 1) {
    const idx = offset + 14;
    const dateKey = addDaysKey(anchorDate, offset);
    const waterMl = pastWater[idx];
    const sugarFreeDay = offset >= -6 ? true : offset === -7 ? false : idx % 2 === 0;

    dailyLogs[dateKey] = {
      date: dateKey,
      top3: [
        'Complete core morning focus block',
        'Hit daily hydration & movement rhythm',
        'Unplug 45 min before bedtime',
      ],
      todos: [
        {
          id: `todo-${dateKey}-1`,
          title: 'Morning hydration + sunlight walk',
          done: true,
          scheduledHour: 8,
          durationMin: 30,
          priority: 'high',
          createdAt: `${dateKey}T07:30:00`,
        },
        {
          id: `todo-${dateKey}-2`,
          title: 'Deep craft sprint',
          done: idx % 3 !== 0,
          scheduledHour: 10,
          durationMin: 90,
          priority: 'high',
          createdAt: `${dateKey}T08:00:00`,
        },
      ],
      waterMl,
      waterUndoStack: buildWaterStack(waterMl),
      meals: [
        {
          id: `meal-${dateKey}-1`,
          name: 'Berry Greek Yogurt Bowl',
          category: 'breakfast',
          time: '08:30',
          calories: 380,
          sugarFree: true,
        },
        {
          id: `meal-${dateKey}-2`,
          name: 'Herb Salmon & Quinoa Greens',
          category: 'lunch',
          time: '13:00',
          calories: 560,
          sugarFree: sugarFreeDay,
        },
      ],
      sugarFreeDay,
      supplementsTakenIds:
        idx % 2 === 0
          ? ['supp-vitd', 'supp-omega', 'supp-bcomplex', 'supp-mag']
          : ['supp-vitd', 'supp-omega', 'supp-mag'],
      steps: pastSteps[idx],
      readingPages: pastReading[idx],
      readingBook: 'Atomic Habits',
      sleep: pastSleepProfiles[idx],
      windDownDoneIds:
        pastSleepProfiles[idx].hours >= 7.5
          ? ['wd-lights', 'wd-screens', 'wd-tea', 'wd-read']
          : ['wd-lights', 'wd-tea'],
    };
  }

  dailyLogs[todayKey] = {
    date: todayKey,
    top3: [
      'Ship 2027 Q1 personal roadmap draft',
      'Finish Pilates Flow + 8,000 steps',
      'Evening chamomile tea & lights dim by 22:15',
    ],
    todos: [
      {
        id: 'todo-today-1',
        title: 'Morning hydration + Vitamin D & Omega-3',
        done: true,
        scheduledHour: 8,
        durationMin: 20,
        priority: 'high',
        createdAt: `${todayKey}T07:15:00`,
      },
      {
        id: 'todo-today-2',
        title: 'Outline 2027 Life Wheel milestone targets',
        done: true,
        scheduledHour: 10,
        durationMin: 60,
        priority: 'high',
        createdAt: `${todayKey}T08:30:00`,
      },
      {
        id: 'todo-today-3',
        title: 'UX Research flashcards & sprint review',
        done: false,
        scheduledHour: 14,
        durationMin: 45,
        priority: 'medium',
        createdAt: `${todayKey}T09:00:00`,
      },
      {
        id: 'todo-today-4',
        title: 'Evening stretch & 20-min walk',
        done: false,
        scheduledHour: 17,
        durationMin: 30,
        priority: 'medium',
        createdAt: `${todayKey}T09:15:00`,
      },
      {
        id: 'todo-today-5',
        title: 'Read 15 pages of Atomic Habits',
        done: false,
        scheduledHour: null,
        durationMin: 25,
        priority: 'low',
        createdAt: `${todayKey}T09:20:00`,
      },
    ],
    waterMl: 1250,
    waterUndoStack: [500, 500, 250],
    meals: [
      {
        id: 'meal-today-1',
        name: 'Matcha Chia Pudding & Raspberries',
        category: 'breakfast',
        time: '08:20',
        calories: 360,
        sugarFree: true,
      },
      {
        id: 'meal-today-2',
        name: 'Roasted Harvest Bowl with Avocado',
        category: 'lunch',
        time: '12:50',
        calories: 540,
        sugarFree: true,
      },
    ],
    sugarFreeDay: true,
    supplementsTakenIds: ['supp-vitd', 'supp-omega'],
    steps: 6240,
    readingPages: 14,
    readingBook: 'Atomic Habits',
    sleep: {
      hours: 7.5,
      quality: 'good',
      bedtime: '23:00',
      wakeTime: '06:30',
    },
    windDownDoneIds: ['wd-lights', 'wd-tea'],
  };

  const hydrationDates: string[] = [];
  for (let o = -9; o <= 0; o += 1) {
    hydrationDates.push(addDaysKey(anchorDate, o));
  }
  const pilatesDates = [-12, -10, -7, -5, -3, -1].map((o) =>
    addDaysKey(anchorDate, o)
  );
  const readingDates = [-11, -9, -8, -6, -4, -2, -1].map((o) =>
    addDaysKey(anchorDate, o)
  );
  const sugarFreeDates = [-6, -5, -4, -3, -2, -1, 0].map((o) =>
    addDaysKey(anchorDate, o)
  );
  const journalDates = [-10, -7, -4, -2, 0].map((o) =>
    addDaysKey(anchorDate, o)
  );

  return {
    schemaVersion: 1,
    profile: {
      name: 'Ari',
      theme: 'magenta-bloom',
      dailyWaterGoalMl: 2000,
      dailyStepsGoal: 8000,
      dailyReadingGoalPages: 20,
      sleepGoalHours: 8,
      targetBedtime: '22:45',
      targetWakeTime: '06:45',
      dreamYear: 2027,
      visionStatement:
        'Strong body, calm mind, focused craft, and intentional joy in 2027.',
    },
    dailyLogs,
    supplements: [
      {
        id: 'supp-vitd',
        name: 'Vitamin D3 + K2',
        dosage: '2000 IU',
        reminderTime: '08:00',
        note: 'Take with breakfast',
        color: '#FDE047',
      },
      {
        id: 'supp-omega',
        name: 'Omega-3',
        dosage: '1000 mg',
        reminderTime: '08:30',
        note: 'EPA/DHA brain & heart support',
        color: '#FF7AB8',
      },
      {
        id: 'supp-bcomplex',
        name: 'B-Complex',
        dosage: '1 capsule',
        reminderTime: '12:30',
        note: 'Midday steady energy',
        color: '#C4B5FD',
      },
      {
        id: 'supp-mag',
        name: 'Magnesium Glycinate',
        dosage: '300 mg',
        reminderTime: '21:30',
        note: 'Evening relaxation & sleep',
        color: '#67E8F9',
      },
    ],
    windDownChecklist: [
      { id: 'wd-lights', label: 'Dim warm lights across room', defaultTime: '21:45' },
      { id: 'wd-screens', label: 'Screens off 45m before bed', defaultTime: '22:00' },
      { id: 'wd-tea', label: 'Brew herbal chamomile tea', defaultTime: '22:05' },
      { id: 'wd-read', label: '10-page light fiction or journal', defaultTime: '22:20' },
      { id: 'wd-gratitude', label: 'Write 3 gratitude lines for 2027', defaultTime: '22:35' },
    ],
    events: [
      {
        id: 'evt-pilates',
        title: 'Pilates Flow',
        date: startKey,
        startTime: '08:00',
        durationMin: 60,
        category: 'health',
        color: '#FF7AB8',
        location: "Just Dish's Studio",
        recurrence: { type: 'weekly', daysOfWeek: [1, 3] },
      },
      {
        id: 'evt-study-sprint',
        title: 'Deep Study Sprint',
        date: startKey,
        startTime: '18:00',
        durationMin: 90,
        category: 'study',
        color: '#C4B5FD',
        location: 'Home Desk',
        recurrence: { type: 'weekly', daysOfWeek: [2, 4] },
      },
      {
        id: 'evt-sunday-reset',
        title: '2027 Sunday Reset',
        date: startKey,
        startTime: '10:00',
        durationMin: 45,
        category: 'personal',
        color: '#F9A8D4',
        recurrence: { type: 'weekly', daysOfWeek: [0] },
      },
      {
        id: 'evt-today-sync',
        title: 'Product Design Sync',
        date: todayKey,
        startTime: '15:00',
        durationMin: 45,
        category: 'work',
        color: '#67E8F9',
      },
      {
        id: 'evt-dentist',
        title: 'Dentist Appointment',
        date: addDaysKey(anchorDate, 1),
        startTime: '16:00',
        durationMin: 60,
        category: 'health',
        color: '#FF7AB8',
      },
      {
        id: 'evt-coffee-maya',
        title: 'Coffee with Maya',
        date: addDaysKey(anchorDate, 2),
        startTime: '11:00',
        durationMin: 60,
        category: 'social',
        color: '#FDBA74',
      },
      {
        id: 'evt-meal-prep',
        title: 'Meal Prep & Groceries',
        date: addDaysKey(anchorDate, 4),
        startTime: '17:30',
        durationMin: 75,
        category: 'personal',
        color: '#86EFAC',
      },
    ],
    habits: [
      {
        id: 'hab-hydration',
        title: 'Morning Hydration',
        icon: '💧',
        color: '#67E8F9',
        targetDaysPerWeek: 7,
        lifeArea: 'body',
        completedDates: hydrationDates,
        createdAt: startKey,
      },
      {
        id: 'hab-pilates',
        title: 'Pilates / Movement',
        icon: '🩰',
        color: '#FF7AB8',
        targetDaysPerWeek: 5,
        lifeArea: 'body',
        completedDates: pilatesDates,
        createdAt: startKey,
      },
      {
        id: 'hab-reading',
        title: 'Read 15 Pages',
        icon: '📖',
        color: '#86EFAC',
        targetDaysPerWeek: 6,
        lifeArea: 'growth',
        completedDates: readingDates,
        createdAt: startKey,
      },
      {
        id: 'hab-nosugar',
        title: 'Zero Added Sugar',
        icon: '🍓',
        color: '#FB7185',
        targetDaysPerWeek: 6,
        lifeArea: 'body',
        completedDates: sugarFreeDates,
        createdAt: startKey,
      },
      {
        id: 'hab-journal',
        title: 'Mindful Journaling',
        icon: '✨',
        color: '#C4B5FD',
        targetDaysPerWeek: 5,
        lifeArea: 'mind',
        completedDates: journalDates,
        createdAt: startKey,
      },
    ],
    studySubjects: [
      {
        id: 'subj-ux',
        name: 'Product & UX Systems',
        color: '#FF7AB8',
        weeklyGoalHours: 6,
        examDate: addDaysKey(anchorDate, 9),
        examTitle: 'Portfolio Case Defense',
        notes: 'Focus on accessibility contrast & spatial layouts.',
        flashcards: [
          {
            id: 'fc-ux-1',
            front: 'Minimum WCAG AA contrast for normal text?',
            back: '4.5:1 relative luminance contrast ratio.',
          },
          {
            id: 'fc-ux-2',
            front: 'Minimum recommended mobile tap target size?',
            back: '44 × 44 CSS pixels.',
          },
        ],
      },
      {
        id: 'subj-ts',
        name: 'TypeScript Architecture',
        color: '#C4B5FD',
        weeklyGoalHours: 5,
        examDate: addDaysKey(anchorDate, 16),
        examTitle: 'Frontend Systems Assessment',
        notes: 'Discriminated unions, type guards & reducer patterns.',
        flashcards: [
          {
            id: 'fc-ts-1',
            front: 'What makes a type predicate safe?',
            back: 'Validating runtime shape thoroughly before returning true.',
          },
        ],
      },
      {
        id: 'subj-spanish',
        name: 'Spanish Fluency B2',
        color: '#FDBA74',
        weeklyGoalHours: 4,
        examDate: addDaysKey(anchorDate, 24),
        examTitle: 'DELE B2 Mock Oral',
        notes: 'Subjunctive triggers & travel conversation drills.',
        flashcards: [
          {
            id: 'fc-es-1',
            front: 'Translate: "Espero que disfrutes el viaje"',
            back: '"I hope you enjoy the trip."',
          },
        ],
      },
      {
        id: 'subj-finance',
        name: 'Personal Wealth & Investing',
        color: '#86EFAC',
        weeklyGoalHours: 4,
        examDate: addDaysKey(anchorDate, 30),
        examTitle: '2027 Asset Allocation Review',
        notes: 'Index fund rebalancing & automated savings rules.',
        flashcards: [
          {
            id: 'fc-fin-1',
            front: 'Emergency fund baseline target?',
            back: '3–6 months of core living expenses in liquid reserves.',
          },
        ],
      },
    ],
    studySessions: [
      {
        id: 'ss-1',
        subjectId: 'subj-ux',
        date: addDaysKey(anchorDate, -6),
        durationMin: 60,
        mode: 'pomodoro',
        completedAt: `${addDaysKey(anchorDate, -6)}T18:30:00`,
      },
      {
        id: 'ss-2',
        subjectId: 'subj-ts',
        date: addDaysKey(anchorDate, -5),
        durationMin: 75,
        mode: 'pomodoro',
        completedAt: `${addDaysKey(anchorDate, -5)}T19:45:00`,
      },
      {
        id: 'ss-3',
        subjectId: 'subj-spanish',
        date: addDaysKey(anchorDate, -4),
        durationMin: 45,
        mode: 'stopwatch',
        completedAt: `${addDaysKey(anchorDate, -4)}T17:15:00`,
      },
      {
        id: 'ss-4',
        subjectId: 'subj-ux',
        date: addDaysKey(anchorDate, -3),
        durationMin: 50,
        mode: 'pomodoro',
        completedAt: `${addDaysKey(anchorDate, -3)}T11:00:00`,
      },
      {
        id: 'ss-5',
        subjectId: 'subj-finance',
        date: addDaysKey(anchorDate, -3),
        durationMin: 45,
        mode: 'manual',
        completedAt: `${addDaysKey(anchorDate, -3)}T20:00:00`,
      },
      {
        id: 'ss-6',
        subjectId: 'subj-ts',
        date: addDaysKey(anchorDate, -2),
        durationMin: 65,
        mode: 'pomodoro',
        completedAt: `${addDaysKey(anchorDate, -2)}T18:45:00`,
      },
      {
        id: 'ss-7',
        subjectId: 'subj-spanish',
        date: addDaysKey(anchorDate, -1),
        durationMin: 40,
        mode: 'stopwatch',
        completedAt: `${addDaysKey(anchorDate, -1)}T09:30:00`,
      },
      {
        id: 'ss-8',
        subjectId: 'subj-ux',
        date: addDaysKey(anchorDate, -1),
        durationMin: 70,
        mode: 'pomodoro',
        completedAt: `${addDaysKey(anchorDate, -1)}T19:15:00`,
      },
      {
        id: 'ss-9',
        subjectId: 'subj-finance',
        date: todayKey,
        durationMin: 60,
        mode: 'pomodoro',
        completedAt: `${todayKey}T10:30:00`,
      },
    ],
    goals2027: [
      {
        id: 'goal-1',
        title: 'Run a confident 10K with steady heart-rate pacing',
        lifeArea: 'body',
        isTop10: true,
        top10Rank: 1,
        done: false,
        progress: 60,
        linkedHabitIds: ['hab-hydration', 'hab-pilates'],
        targetQuarter: 'Q2',
        notes: '3x weekly zone-2 runs + Pilates core work.',
      },
      {
        id: 'goal-2',
        title: 'Maintain an 8h sleep sanctuary 5+ nights/week',
        lifeArea: 'body',
        isTop10: true,
        top10Rank: 2,
        done: true,
        progress: 100,
        linkedHabitIds: ['hab-hydration'],
        targetQuarter: 'Q1',
      },
      {
        id: 'goal-3',
        title: 'Complete 200 calm mindful journaling sessions in 2027',
        lifeArea: 'mind',
        isTop10: true,
        top10Rank: 3,
        done: false,
        progress: 45,
        linkedHabitIds: ['hab-journal'],
        targetQuarter: 'Q3',
      },
      {
        id: 'goal-4',
        title: 'Build 6-month high-yield emergency & freedom fund',
        lifeArea: 'money',
        isTop10: true,
        top10Rank: 4,
        done: false,
        progress: 70,
        linkedHabitIds: ['hab-nosugar'],
        targetQuarter: 'Q2',
      },
      {
        id: 'goal-5',
        title: 'Automate monthly index investing without lifestyle creep',
        lifeArea: 'money',
        isTop10: true,
        top10Rank: 5,
        done: true,
        progress: 100,
        linkedHabitIds: [],
        targetQuarter: 'Q1',
      },
      {
        id: 'goal-6',
        title: 'Plan 12 device-free intentional date nights',
        lifeArea: 'love',
        isTop10: true,
        top10Rank: 6,
        done: false,
        progress: 35,
        linkedHabitIds: ['hab-journal'],
        targetQuarter: 'Q4',
      },
      {
        id: 'goal-7',
        title: 'Host a seasonal Sunday dinner for family every month',
        lifeArea: 'family',
        isTop10: true,
        top10Rank: 7,
        done: false,
        progress: 50,
        linkedHabitIds: [],
        targetQuarter: 'Q2',
      },
      {
        id: 'goal-8',
        title: 'Launch flagship 2027 design system case study',
        lifeArea: 'work',
        isTop10: true,
        top10Rank: 8,
        done: false,
        progress: 55,
        linkedHabitIds: ['hab-reading'],
        targetQuarter: 'Q1',
      },
      {
        id: 'goal-9',
        title: 'Read 24 transformative non-fiction & craft books',
        lifeArea: 'growth',
        isTop10: true,
        top10Rank: 9,
        done: false,
        progress: 40,
        linkedHabitIds: ['hab-reading'],
        targetQuarter: 'Q4',
      },
      {
        id: 'goal-10',
        title: 'Reach conversational Spanish B2 before autumn trip',
        lifeArea: 'growth',
        isTop10: true,
        top10Rank: 10,
        done: false,
        progress: 30,
        linkedHabitIds: ['hab-reading', 'hab-journal'],
        targetQuarter: 'Q3',
      },
      {
        id: 'goal-11',
        title: 'Keep added-sugar treats mindful & weekend-only',
        lifeArea: 'body',
        isTop10: false,
        done: false,
        progress: 75,
        linkedHabitIds: ['hab-nosugar'],
        targetQuarter: 'Q1',
      },
      {
        id: 'goal-12',
        title: 'Mentor two junior designers through portfolio prep',
        lifeArea: 'work',
        isTop10: false,
        done: false,
        progress: 50,
        linkedHabitIds: ['hab-journal'],
        targetQuarter: 'Q3',
      },
    ],
    notes: [
      {
        id: 'note-1',
        title: '2027 Vision & Focus Themes',
        body: 'Anchor every morning with 500ml water, natural light, and one high-craft focus block before checking messages. Keep evenings gentle.',
        tags: ['2027', 'vision', 'rituals'],
        pinned: true,
        createdAt: `${addDaysKey(anchorDate, -10)}T09:00:00`,
        updatedAt: `${todayKey}T08:15:00`,
      },
      {
        id: 'note-2',
        title: 'Pilates & Mobility Cues',
        body: 'Slow eccentric ribcage breathing, neutral pelvis on hundreds, and 5 minutes of hip flexor release after desk work.',
        tags: ['body', 'pilates'],
        pinned: false,
        createdAt: `${addDaysKey(anchorDate, -6)}T18:00:00`,
        updatedAt: `${addDaysKey(anchorDate, -6)}T18:00:00`,
      },
      {
        id: 'note-3',
        title: 'Atomic Habits Key Takeaways',
        body: 'Make good habits obvious, attractive, easy, and satisfying. Never miss twice on hydration or reading.',
        tags: ['books', 'growth'],
        pinned: false,
        createdAt: `${addDaysKey(anchorDate, -4)}T21:10:00`,
        updatedAt: `${addDaysKey(anchorDate, -2)}T21:30:00`,
      },
      {
        id: 'note-4',
        title: 'Sunday Reset Groceries',
        body: 'Matcha, chia seeds, Greek yogurt, wild salmon, baby spinach, avocados, chamomile tea, berries.',
        tags: ['food', 'sugar-free'],
        pinned: false,
        createdAt: `${addDaysKey(anchorDate, -1)}T11:00:00`,
        updatedAt: `${addDaysKey(anchorDate, -1)}T11:00:00`,
      },
    ],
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
