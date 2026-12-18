export type SectionId =
  | 'today'
  | 'week'
  | 'sleep'
  | 'habits'
  | 'study'
  | 'notes'
  | 'coaches'
  | 'goals'
  | 'me';

export type LifeAreaId =
  | 'body'
  | 'mind'
  | 'money'
  | 'love'
  | 'family'
  | 'work'
  | 'growth';

export type ThemeId = 'magenta-bloom' | 'velvet-plum' | 'rose-quartz';

export type SleepQuality = 'poor' | 'fair' | 'good' | 'great';

export type TodoPriority = 'high' | 'medium' | 'low';

export type MealCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type EventCategory = 'health' | 'study' | 'work' | 'personal' | 'social';

export interface UserProfile {
  name: string;
  theme: ThemeId;
  dailyWaterGoalMl: number;
  dailyStepsGoal: number;
  dailyReadingGoalPages: number;
  sleepGoalHours: number;
  targetBedtime: string;
  targetWakeTime: string;
  dreamYear: number;
  visionStatement: string;
}

export interface TodoItem {
  id: string;
  title: string;
  done: boolean;
  scheduledHour: number | null;
  durationMin: number;
  priority: TodoPriority;
  createdAt: string;
}

export interface MealEntry {
  id: string;
  name: string;
  category: MealCategory;
  time: string;
  calories?: number;
  notes?: string;
  sugarFree: boolean;
}

export interface SleepLog {
  hours: number;
  quality: SleepQuality;
  bedtime: string;
  wakeTime: string;
  notes?: string;
}

export interface DailyLog {
  date: string;
  top3: string[];
  todos: TodoItem[];
  waterMl: number;
  waterUndoStack: number[];
  meals: MealEntry[];
  sugarFreeDay: boolean;
  supplementsTakenIds: string[];
  steps: number;
  readingPages: number;
  readingBook: string;
  sleep: SleepLog | null;
  windDownDoneIds: string[];
}

export interface SupplementItem {
  id: string;
  name: string;
  dosage: string;
  reminderTime: string;
  note?: string;
  color: string;
}

export interface WindDownItem {
  id: string;
  label: string;
  defaultTime?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  startTime: string;
  durationMin: number;
  category: EventCategory;
  color: string;
  location?: string;
  recurrence?: {
    type: 'weekly';
    daysOfWeek: number[];
  };
}

export interface HabitItem {
  id: string;
  title: string;
  icon: string;
  color: string;
  targetDaysPerWeek: number;
  lifeArea?: LifeAreaId;
  completedDates: string[];
  createdAt: string;
}

export interface StudySubject {
  id: string;
  name: string;
  color: string;
  weeklyGoalHours: number;
  examDate: string | null;
  examTitle?: string;
  notes: string;
  flashcards?: Array<{ id: string; front: string; back: string }>;
}

export interface StudySession {
  id: string;
  subjectId: string;
  date: string;
  durationMin: number;
  mode: 'pomodoro' | 'stopwatch' | 'manual';
  completedAt: string;
}

export interface Goal2027Item {
  id: string;
  title: string;
  lifeArea: LifeAreaId;
  isTop10: boolean;
  top10Rank?: number;
  done: boolean;
  progress: number;
  linkedHabitIds: string[];
  targetQuarter?: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  notes?: string;
}

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MedalRuleKey =
  | 'water_goal_3d'
  | 'sugar_free_5d'
  | 'habit_streak_7d'
  | 'sleep_consistency_80'
  | 'study_5h_week'
  | 'reading_100p'
  | 'goal_2027_first'
  | 'steps_50k_week';

export interface MedalItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  ruleKey: MedalRuleKey;
}

export interface PlannerState {
  schemaVersion: 1;
  profile: UserProfile;
  dailyLogs: Record<string, DailyLog>;
  supplements: SupplementItem[];
  windDownChecklist: WindDownItem[];
  events: CalendarEvent[];
  habits: HabitItem[];
  studySubjects: StudySubject[];
  studySessions: StudySession[];
  goals2027: Goal2027Item[];
  notes: NoteItem[];
  medals: MedalItem[];
  quoteIndex: number;
}

export interface PlannerExportPayload {
  schemaVersion: 1;
  exportedAt: string;
  state: PlannerState;
}
