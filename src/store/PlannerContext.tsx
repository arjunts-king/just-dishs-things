import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from 'react';
import type {
  CalendarEvent,
  DailyLog,
  Goal2027Item,
  HabitItem,
  MealEntry,
  NoteItem,
  PlannerState,
  SectionId,
  SleepLog,
  StudySession,
  StudySubject,
  SupplementItem,
  ThemeId,
  TodoItem,
  TodoPriority,
  UserProfile,
} from '../types/planner';
import { fireGoalConfetti } from '../utils/confetti';
import { toLocalDateKey } from '../utils/date';
import { createEmptyDailyLog, DAILY_QUOTES } from './seed';
import {
  exportStateJson,
  importStateJson,
  loadPlannerState,
  resetToSeedState,
  savePlannerState,
} from './storage';

const SECTION_IDS: SectionId[] = [
  'today',
  'week',
  'sleep',
  'habits',
  'study',
  'notes',
  'coaches',
  'goals',
  'me',
];

function isValidSectionId(v: string): v is SectionId {
  return (SECTION_IDS as string[]).includes(v);
}

function readHashSection(): SectionId {
  if (typeof window === 'undefined') return 'today';
  const raw = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  return isValidSectionId(raw) ? raw : 'today';
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

type PlannerAction =
  | { type: 'SET_STATE'; state: PlannerState }
  | { type: 'SET_THEME'; theme: ThemeId }
  | { type: 'UPDATE_PROFILE'; patch: Partial<UserProfile> }
  | { type: 'CYCLE_QUOTE' }
  | { type: 'SET_TOP3'; dateKey: string; top3: string[] }
  | {
      type: 'ADD_TODO';
      dateKey: string;
      input: {
        title: string;
        scheduledHour?: number | null;
        durationMin?: number;
        priority?: TodoPriority;
      };
    }
  | {
      type: 'UPDATE_TODO';
      dateKey: string;
      todoId: string;
      patch: Partial<Omit<TodoItem, 'id' | 'createdAt'>>;
    }
  | { type: 'TOGGLE_TODO'; dateKey: string; todoId: string }
  | { type: 'DELETE_TODO'; dateKey: string; todoId: string }
  | {
      type: 'RESCHEDULE_TODO';
      dateKey: string;
      todoId: string;
      scheduledHour: number | null;
    }
  | { type: 'ADD_WATER'; dateKey: string; amountMl: number }
  | { type: 'UNDO_WATER'; dateKey: string }
  | { type: 'ADD_MEAL'; dateKey: string; meal: Omit<MealEntry, 'id'> }
  | { type: 'DELETE_MEAL'; dateKey: string; mealId: string }
  | { type: 'TOGGLE_SUGAR_FREE_DAY'; dateKey: string; value?: boolean }
  | { type: 'TOGGLE_SUPPLEMENT_TAKEN'; dateKey: string; supplementId: string }
  | { type: 'ADD_SUPPLEMENT'; item: Omit<SupplementItem, 'id'> }
  | {
      type: 'UPDATE_SUPPLEMENT';
      id: string;
      patch: Partial<Omit<SupplementItem, 'id'>>;
    }
  | { type: 'DELETE_SUPPLEMENT'; id: string }
  | { type: 'SET_STEPS'; dateKey: string; steps: number }
  | { type: 'ADD_STEPS'; dateKey: string; delta: number }
  | { type: 'SET_READING_PAGES'; dateKey: string; pages: number; book?: string }
  | { type: 'ADD_READING_PAGES'; dateKey: string; delta: number }
  | { type: 'UPSERT_SLEEP_LOG'; dateKey: string; sleep: SleepLog }
  | { type: 'DELETE_SLEEP_LOG'; dateKey: string }
  | { type: 'TOGGLE_WIND_DOWN_ITEM'; dateKey: string; itemId: string }
  | { type: 'ADD_WIND_DOWN_ITEM'; label: string; defaultTime?: string }
  | { type: 'DELETE_WIND_DOWN_ITEM'; id: string }
  | { type: 'ADD_EVENT'; event: Omit<CalendarEvent, 'id'> }
  | {
      type: 'UPDATE_EVENT';
      id: string;
      patch: Partial<Omit<CalendarEvent, 'id'>>;
    }
  | { type: 'DELETE_EVENT'; id: string }
  | {
      type: 'ADD_HABIT';
      habit: Omit<HabitItem, 'id' | 'completedDates' | 'createdAt'>;
    }
  | {
      type: 'UPDATE_HABIT';
      id: string;
      patch: Partial<Omit<HabitItem, 'id' | 'createdAt'>>;
    }
  | { type: 'DELETE_HABIT'; id: string }
  | { type: 'TOGGLE_HABIT_DATE'; habitId: string; dateKey: string }
  | { type: 'ADD_STUDY_SUBJECT'; subject: Omit<StudySubject, 'id'> }
  | {
      type: 'UPDATE_STUDY_SUBJECT';
      id: string;
      patch: Partial<Omit<StudySubject, 'id'>>;
    }
  | { type: 'DELETE_STUDY_SUBJECT'; id: string }
  | {
      type: 'LOG_STUDY_SESSION';
      session: Omit<StudySession, 'id' | 'completedAt'>;
    }
  | { type: 'DELETE_STUDY_SESSION'; id: string }
  | { type: 'ADD_GOAL'; goal: Omit<Goal2027Item, 'id'> }
  | {
      type: 'UPDATE_GOAL';
      id: string;
      patch: Partial<Omit<Goal2027Item, 'id'>>;
    }
  | { type: 'TOGGLE_GOAL'; id: string }
  | { type: 'DELETE_GOAL'; id: string }
  | {
      type: 'ADD_NOTE';
      note: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>;
    }
  | {
      type: 'UPDATE_NOTE';
      id: string;
      patch: Partial<Omit<NoteItem, 'id' | 'createdAt'>>;
    }
  | { type: 'DELETE_NOTE'; id: string }
  | { type: 'TOGGLE_PIN_NOTE'; id: string };

function withDailyLog(
  state: PlannerState,
  dateKey: string,
  updater: (log: DailyLog) => DailyLog
): PlannerState {
  const current =
    state.dailyLogs[dateKey] ??
    createEmptyDailyLog(dateKey, state.dailyLogs[toLocalDateKey()]?.readingBook);
  return {
    ...state,
    dailyLogs: {
      ...state.dailyLogs,
      [dateKey]: updater(current),
    },
  };
}

function plannerReducer(
  state: PlannerState,
  action: PlannerAction
): PlannerState {
  switch (action.type) {
    case 'SET_STATE':
      return action.state;

    case 'SET_THEME':
      return {
        ...state,
        profile: { ...state.profile, theme: action.theme },
      };

    case 'UPDATE_PROFILE':
      return {
        ...state,
        profile: { ...state.profile, ...action.patch },
      };

    case 'CYCLE_QUOTE':
      return {
        ...state,
        quoteIndex: (state.quoteIndex + 1) % DAILY_QUOTES.length,
      };

    case 'SET_TOP3':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        top3: action.top3.slice(0, 3),
      }));

    case 'ADD_TODO': {
      const title = action.input.title.trim();
      if (!title) return state;
      const newTodo: TodoItem = {
        id: createId('todo'),
        title,
        done: false,
        scheduledHour: action.input.scheduledHour ?? null,
        durationMin: action.input.durationMin ?? 30,
        priority: action.input.priority ?? 'medium',
        createdAt: new Date().toISOString(),
      };
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        todos: [...log.todos, newTodo],
      }));
    }

    case 'UPDATE_TODO':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        todos: log.todos.map((t) =>
          t.id === action.todoId ? { ...t, ...action.patch } : t
        ),
      }));

    case 'TOGGLE_TODO':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        todos: log.todos.map((t) =>
          t.id === action.todoId ? { ...t, done: !t.done } : t
        ),
      }));

    case 'DELETE_TODO':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        todos: log.todos.filter((t) => t.id !== action.todoId),
      }));

    case 'RESCHEDULE_TODO':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        todos: log.todos.map((t) =>
          t.id === action.todoId
            ? { ...t, scheduledHour: action.scheduledHour }
            : t
        ),
      }));

    case 'ADD_WATER':
      if (action.amountMl <= 0) return state;
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        waterMl: log.waterMl + action.amountMl,
        waterUndoStack: [...log.waterUndoStack, action.amountMl],
      }));

    case 'UNDO_WATER':
      return withDailyLog(state, action.dateKey, (log) => {
        if (log.waterUndoStack.length === 0) return log;
        const nextStack = [...log.waterUndoStack];
        const last = nextStack.pop() ?? 0;
        return {
          ...log,
          waterMl: Math.max(0, log.waterMl - last),
          waterUndoStack: nextStack,
        };
      });

    case 'ADD_MEAL': {
      const meal: MealEntry = {
        ...action.meal,
        id: createId('meal'),
      };
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        meals: [...log.meals, meal],
        sugarFreeDay: meal.sugarFree ? log.sugarFreeDay : false,
      }));
    }

    case 'DELETE_MEAL':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        meals: log.meals.filter((m) => m.id !== action.mealId),
      }));

    case 'TOGGLE_SUGAR_FREE_DAY':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        sugarFreeDay:
          typeof action.value === 'boolean' ? action.value : !log.sugarFreeDay,
      }));

    case 'TOGGLE_SUPPLEMENT_TAKEN':
      return withDailyLog(state, action.dateKey, (log) => {
        const exists = log.supplementsTakenIds.includes(action.supplementId);
        return {
          ...log,
          supplementsTakenIds: exists
            ? log.supplementsTakenIds.filter((id) => id !== action.supplementId)
            : [...log.supplementsTakenIds, action.supplementId],
        };
      });

    case 'ADD_SUPPLEMENT':
      return {
        ...state,
        supplements: [
          ...state.supplements,
          { ...action.item, id: createId('supp') },
        ],
      };

    case 'UPDATE_SUPPLEMENT':
      return {
        ...state,
        supplements: state.supplements.map((s) =>
          s.id === action.id ? { ...s, ...action.patch } : s
        ),
      };

    case 'DELETE_SUPPLEMENT': {
      const nextLogs: Record<string, DailyLog> = {};
      for (const [dateKey, log] of Object.entries(state.dailyLogs)) {
        nextLogs[dateKey] = log.supplementsTakenIds.includes(action.id)
          ? {
              ...log,
              supplementsTakenIds: log.supplementsTakenIds.filter(
                (id) => id !== action.id
              ),
            }
          : log;
      }
      return {
        ...state,
        supplements: state.supplements.filter((s) => s.id !== action.id),
        dailyLogs: nextLogs,
      };
    }

    case 'SET_STEPS':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        steps: Math.max(0, Math.round(action.steps)),
      }));

    case 'ADD_STEPS':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        steps: Math.max(0, log.steps + Math.round(action.delta)),
      }));

    case 'SET_READING_PAGES':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        readingPages: Math.max(0, Math.round(action.pages)),
        readingBook: action.book ?? log.readingBook,
      }));

    case 'ADD_READING_PAGES':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        readingPages: Math.max(0, log.readingPages + Math.round(action.delta)),
      }));

    case 'UPSERT_SLEEP_LOG':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        sleep: action.sleep,
      }));

    case 'DELETE_SLEEP_LOG':
      return withDailyLog(state, action.dateKey, (log) => ({
        ...log,
        sleep: null,
      }));

    case 'TOGGLE_WIND_DOWN_ITEM':
      return withDailyLog(state, action.dateKey, (log) => {
        const exists = log.windDownDoneIds.includes(action.itemId);
        return {
          ...log,
          windDownDoneIds: exists
            ? log.windDownDoneIds.filter((id) => id !== action.itemId)
            : [...log.windDownDoneIds, action.itemId],
        };
      });

    case 'ADD_WIND_DOWN_ITEM': {
      const label = action.label.trim();
      if (!label) return state;
      return {
        ...state,
        windDownChecklist: [
          ...state.windDownChecklist,
          { id: createId('wd'), label, defaultTime: action.defaultTime },
        ],
      };
    }

    case 'DELETE_WIND_DOWN_ITEM': {
      const nextLogs: Record<string, DailyLog> = {};
      for (const [dateKey, log] of Object.entries(state.dailyLogs)) {
        nextLogs[dateKey] = log.windDownDoneIds.includes(action.id)
          ? {
              ...log,
              windDownDoneIds: log.windDownDoneIds.filter(
                (id) => id !== action.id
              ),
            }
          : log;
      }
      return {
        ...state,
        windDownChecklist: state.windDownChecklist.filter(
          (w) => w.id !== action.id
        ),
        dailyLogs: nextLogs,
      };
    }

    case 'ADD_EVENT':
      return {
        ...state,
        events: [...state.events, { ...action.event, id: createId('evt') }],
      };

    case 'UPDATE_EVENT':
      return {
        ...state,
        events: state.events.map((e) =>
          e.id === action.id ? { ...e, ...action.patch } : e
        ),
      };

    case 'DELETE_EVENT':
      return {
        ...state,
        events: state.events.filter((e) => e.id !== action.id),
      };

    case 'ADD_HABIT':
      return {
        ...state,
        habits: [
          ...state.habits,
          {
            ...action.habit,
            id: createId('hab'),
            completedDates: [],
            createdAt: toLocalDateKey(),
          },
        ],
      };

    case 'UPDATE_HABIT':
      return {
        ...state,
        habits: state.habits.map((h) =>
          h.id === action.id ? { ...h, ...action.patch } : h
        ),
      };

    case 'DELETE_HABIT':
      return {
        ...state,
        habits: state.habits.filter((h) => h.id !== action.id),
        goals2027: state.goals2027.map((g) =>
          g.linkedHabitIds.includes(action.id)
            ? {
                ...g,
                linkedHabitIds: g.linkedHabitIds.filter(
                  (hid) => hid !== action.id
                ),
              }
            : g
        ),
      };

    case 'TOGGLE_HABIT_DATE':
      return {
        ...state,
        habits: state.habits.map((h) => {
          if (h.id !== action.habitId) return h;
          const exists = h.completedDates.includes(action.dateKey);
          return {
            ...h,
            completedDates: exists
              ? h.completedDates.filter((d) => d !== action.dateKey)
              : [...h.completedDates, action.dateKey].sort(),
          };
        }),
      };

    case 'ADD_STUDY_SUBJECT':
      return {
        ...state,
        studySubjects: [
          ...state.studySubjects,
          { ...action.subject, id: createId('subj') },
        ],
      };

    case 'UPDATE_STUDY_SUBJECT':
      return {
        ...state,
        studySubjects: state.studySubjects.map((s) =>
          s.id === action.id ? { ...s, ...action.patch } : s
        ),
      };

    case 'DELETE_STUDY_SUBJECT':
      return {
        ...state,
        studySubjects: state.studySubjects.filter((s) => s.id !== action.id),
        studySessions: state.studySessions.filter(
          (s) => s.subjectId !== action.id
        ),
      };

    case 'LOG_STUDY_SESSION':
      return {
        ...state,
        studySessions: [
          ...state.studySessions,
          {
            ...action.session,
            id: createId('ss'),
            completedAt: new Date().toISOString(),
          },
        ],
      };

    case 'DELETE_STUDY_SESSION':
      return {
        ...state,
        studySessions: state.studySessions.filter((s) => s.id !== action.id),
      };

    case 'ADD_GOAL':
      return {
        ...state,
        goals2027: [
          ...state.goals2027,
          { ...action.goal, id: createId('goal') },
        ],
      };

    case 'UPDATE_GOAL':
      return {
        ...state,
        goals2027: state.goals2027.map((g) =>
          g.id === action.id ? { ...g, ...action.patch } : g
        ),
      };

    case 'TOGGLE_GOAL':
      return {
        ...state,
        goals2027: state.goals2027.map((g) => {
          if (g.id !== action.id) return g;
          const nextDone = !g.done;
          return {
            ...g,
            done: nextDone,
            progress: nextDone ? 100 : 0,
          };
        }),
      };

    case 'DELETE_GOAL':
      return {
        ...state,
        goals2027: state.goals2027.filter((g) => g.id !== action.id),
      };

    case 'ADD_NOTE': {
      const now = new Date().toISOString();
      return {
        ...state,
        notes: [
          {
            ...action.note,
            id: createId('note'),
            createdAt: now,
            updatedAt: now,
          },
          ...state.notes,
        ],
      };
    }

    case 'UPDATE_NOTE':
      return {
        ...state,
        notes: state.notes.map((n) =>
          n.id === action.id
            ? { ...n, ...action.patch, updatedAt: new Date().toISOString() }
            : n
        ),
      };

    case 'DELETE_NOTE':
      return {
        ...state,
        notes: state.notes.filter((n) => n.id !== action.id),
      };

    case 'TOGGLE_PIN_NOTE':
      return {
        ...state,
        notes: state.notes.map((n) =>
          n.id === action.id
            ? { ...n, pinned: !n.pinned, updatedAt: new Date().toISOString() }
            : n
        ),
      };

    default:
      return state;
  }
}

export interface PlannerActions {
  setTheme: (theme: ThemeId) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  cycleQuote: () => void;
  setTop3: (dateKey: string, top3: string[]) => void;
  addTodo: (
    dateKey: string,
    input: {
      title: string;
      scheduledHour?: number | null;
      durationMin?: number;
      priority?: TodoPriority;
    }
  ) => void;
  updateTodo: (
    dateKey: string,
    todoId: string,
    patch: Partial<Omit<TodoItem, 'id' | 'createdAt'>>
  ) => void;
  toggleTodo: (dateKey: string, todoId: string) => void;
  deleteTodo: (dateKey: string, todoId: string) => void;
  rescheduleTodo: (
    dateKey: string,
    todoId: string,
    scheduledHour: number | null
  ) => void;
  addWater: (dateKey: string, amountMl: number) => void;
  undoWater: (dateKey: string) => void;
  addMeal: (dateKey: string, meal: Omit<MealEntry, 'id'>) => void;
  deleteMeal: (dateKey: string, mealId: string) => void;
  toggleSugarFreeDay: (dateKey: string, value?: boolean) => void;
  toggleSupplementTaken: (dateKey: string, supplementId: string) => void;
  addSupplement: (item: Omit<SupplementItem, 'id'>) => void;
  updateSupplement: (
    id: string,
    patch: Partial<Omit<SupplementItem, 'id'>>
  ) => void;
  deleteSupplement: (id: string) => void;
  setSteps: (dateKey: string, steps: number) => void;
  addSteps: (dateKey: string, delta: number) => void;
  setReadingPages: (dateKey: string, pages: number, book?: string) => void;
  addReadingPages: (dateKey: string, delta: number) => void;
  upsertSleepLog: (dateKey: string, sleep: SleepLog) => void;
  deleteSleepLog: (dateKey: string) => void;
  toggleWindDownItem: (dateKey: string, itemId: string) => void;
  addWindDownItem: (label: string, defaultTime?: string) => void;
  deleteWindDownItem: (id: string) => void;
  addEvent: (event: Omit<CalendarEvent, 'id'>) => void;
  updateEvent: (
    id: string,
    patch: Partial<Omit<CalendarEvent, 'id'>>
  ) => void;
  deleteEvent: (id: string) => void;
  addHabit: (
    habit: Omit<HabitItem, 'id' | 'completedDates' | 'createdAt'>
  ) => void;
  updateHabit: (
    id: string,
    patch: Partial<Omit<HabitItem, 'id' | 'createdAt'>>
  ) => void;
  deleteHabit: (id: string) => void;
  toggleHabitDate: (habitId: string, dateKey: string) => void;
  addStudySubject: (subject: Omit<StudySubject, 'id'>) => void;
  updateStudySubject: (
    id: string,
    patch: Partial<Omit<StudySubject, 'id'>>
  ) => void;
  deleteStudySubject: (id: string) => void;
  logStudySession: (
    session: Omit<StudySession, 'id' | 'completedAt'>
  ) => void;
  deleteStudySession: (id: string) => void;
  addGoal: (goal: Omit<Goal2027Item, 'id'>) => void;
  updateGoal: (
    id: string,
    patch: Partial<Omit<Goal2027Item, 'id'>>
  ) => void;
  toggleGoal: (id: string) => void;
  deleteGoal: (id: string) => void;
  addNote: (note: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateNote: (
    id: string,
    patch: Partial<Omit<NoteItem, 'id' | 'createdAt'>>
  ) => void;
  deleteNote: (id: string) => void;
  togglePinNote: (id: string) => void;
  exportData: () => string;
  importState: (rawJson: string) => { ok: true } | { ok: false; error: string };
  resetData: () => void;
}

export interface PlannerContextValue {
  state: PlannerState;
  activeSection: SectionId;
  setActiveSection: (section: SectionId) => void;
  selectedDate: string;
  setSelectedDate: (dateKey: string) => void;
  actions: PlannerActions;
}

const PlannerContext = createContext<PlannerContextValue | null>(null);

export const PlannerProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, dispatch] = useReducer(plannerReducer, undefined, () =>
    loadPlannerState(new Date())
  );
  const [activeSection, setActiveSectionState] = useState<SectionId>(() =>
    readHashSection()
  );
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    toLocalDateKey(new Date())
  );

  useEffect(() => {
    savePlannerState(state);
  }, [state]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      setActiveSectionState(readHashSection());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const setActiveSection = useCallback((section: SectionId) => {
    setActiveSectionState(section);
    if (typeof window !== 'undefined') {
      const targetHash = `#${section}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    }
  }, []);

  const actions = useMemo<PlannerActions>(
    () => ({
      setTheme: (theme) => dispatch({ type: 'SET_THEME', theme }),
      updateProfile: (patch) => dispatch({ type: 'UPDATE_PROFILE', patch }),
      cycleQuote: () => dispatch({ type: 'CYCLE_QUOTE' }),
      setTop3: (dateKey, top3) =>
        dispatch({ type: 'SET_TOP3', dateKey, top3 }),
      addTodo: (dateKey, input) =>
        dispatch({ type: 'ADD_TODO', dateKey, input }),
      updateTodo: (dateKey, todoId, patch) =>
        dispatch({ type: 'UPDATE_TODO', dateKey, todoId, patch }),
      toggleTodo: (dateKey, todoId) =>
        dispatch({ type: 'TOGGLE_TODO', dateKey, todoId }),
      deleteTodo: (dateKey, todoId) =>
        dispatch({ type: 'DELETE_TODO', dateKey, todoId }),
      rescheduleTodo: (dateKey, todoId, scheduledHour) =>
        dispatch({ type: 'RESCHEDULE_TODO', dateKey, todoId, scheduledHour }),
      addWater: (dateKey, amountMl) =>
        dispatch({ type: 'ADD_WATER', dateKey, amountMl }),
      undoWater: (dateKey) => dispatch({ type: 'UNDO_WATER', dateKey }),
      addMeal: (dateKey, meal) => dispatch({ type: 'ADD_MEAL', dateKey, meal }),
      deleteMeal: (dateKey, mealId) =>
        dispatch({ type: 'DELETE_MEAL', dateKey, mealId }),
      toggleSugarFreeDay: (dateKey, value) =>
        dispatch({ type: 'TOGGLE_SUGAR_FREE_DAY', dateKey, value }),
      toggleSupplementTaken: (dateKey, supplementId) =>
        dispatch({ type: 'TOGGLE_SUPPLEMENT_TAKEN', dateKey, supplementId }),
      addSupplement: (item) => dispatch({ type: 'ADD_SUPPLEMENT', item }),
      updateSupplement: (id, patch) =>
        dispatch({ type: 'UPDATE_SUPPLEMENT', id, patch }),
      deleteSupplement: (id) => dispatch({ type: 'DELETE_SUPPLEMENT', id }),
      setSteps: (dateKey, steps) =>
        dispatch({ type: 'SET_STEPS', dateKey, steps }),
      addSteps: (dateKey, delta) =>
        dispatch({ type: 'ADD_STEPS', dateKey, delta }),
      setReadingPages: (dateKey, pages, book) =>
        dispatch({ type: 'SET_READING_PAGES', dateKey, pages, book }),
      addReadingPages: (dateKey, delta) =>
        dispatch({ type: 'ADD_READING_PAGES', dateKey, delta }),
      upsertSleepLog: (dateKey, sleep) =>
        dispatch({ type: 'UPSERT_SLEEP_LOG', dateKey, sleep }),
      deleteSleepLog: (dateKey) =>
        dispatch({ type: 'DELETE_SLEEP_LOG', dateKey }),
      toggleWindDownItem: (dateKey, itemId) =>
        dispatch({ type: 'TOGGLE_WIND_DOWN_ITEM', dateKey, itemId }),
      addWindDownItem: (label, defaultTime) =>
        dispatch({ type: 'ADD_WIND_DOWN_ITEM', label, defaultTime }),
      deleteWindDownItem: (id) =>
        dispatch({ type: 'DELETE_WIND_DOWN_ITEM', id }),
      addEvent: (event) => dispatch({ type: 'ADD_EVENT', event }),
      updateEvent: (id, patch) => dispatch({ type: 'UPDATE_EVENT', id, patch }),
      deleteEvent: (id) => dispatch({ type: 'DELETE_EVENT', id }),
      addHabit: (habit) => dispatch({ type: 'ADD_HABIT', habit }),
      updateHabit: (id, patch) => dispatch({ type: 'UPDATE_HABIT', id, patch }),
      deleteHabit: (id) => dispatch({ type: 'DELETE_HABIT', id }),
      toggleHabitDate: (habitId, dateKey) =>
        dispatch({ type: 'TOGGLE_HABIT_DATE', habitId, dateKey }),
      addStudySubject: (subject) =>
        dispatch({ type: 'ADD_STUDY_SUBJECT', subject }),
      updateStudySubject: (id, patch) =>
        dispatch({ type: 'UPDATE_STUDY_SUBJECT', id, patch }),
      deleteStudySubject: (id) =>
        dispatch({ type: 'DELETE_STUDY_SUBJECT', id }),
      logStudySession: (session) =>
        dispatch({ type: 'LOG_STUDY_SESSION', session }),
      deleteStudySession: (id) =>
        dispatch({ type: 'DELETE_STUDY_SESSION', id }),
      addGoal: (goal) => dispatch({ type: 'ADD_GOAL', goal }),
      updateGoal: (id, patch) => dispatch({ type: 'UPDATE_GOAL', id, patch }),
      toggleGoal: (id) => {
        const target = state.goals2027.find((g) => g.id === id);
        if (target && !target.done) {
          fireGoalConfetti();
        }
        dispatch({ type: 'TOGGLE_GOAL', id });
      },
      deleteGoal: (id) => dispatch({ type: 'DELETE_GOAL', id }),
      addNote: (note) => dispatch({ type: 'ADD_NOTE', note }),
      updateNote: (id, patch) => dispatch({ type: 'UPDATE_NOTE', id, patch }),
      deleteNote: (id) => dispatch({ type: 'DELETE_NOTE', id }),
      togglePinNote: (id) => dispatch({ type: 'TOGGLE_PIN_NOTE', id }),
      exportData: () => exportStateJson(state),
      importState: (rawJson) => {
        const result = importStateJson(rawJson);
        if (!result.ok) return result;
        dispatch({ type: 'SET_STATE', state: result.state });
        return { ok: true };
      },
      resetData: () => {
        const fresh = resetToSeedState(new Date());
        dispatch({ type: 'SET_STATE', state: fresh });
        setSelectedDate(toLocalDateKey(new Date()));
      },
    }),
    [state]
  );

  const value = useMemo<PlannerContextValue>(
    () => ({
      state,
      activeSection,
      setActiveSection,
      selectedDate,
      setSelectedDate,
      actions,
    }),
    [state, activeSection, setActiveSection, selectedDate]
  );

  return (
    <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>
  );
};

export function usePlanner(): PlannerContextValue {
  const ctx = useContext(PlannerContext);
  if (!ctx) {
    throw new Error('usePlanner must be used within a PlannerProvider');
  }
  return ctx;
}
