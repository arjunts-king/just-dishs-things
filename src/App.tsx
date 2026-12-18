import React from 'react';
import { MotionConfig } from 'framer-motion';
import { PlannerProvider, usePlanner } from './store/PlannerContext';
import { AppShell } from './components/layout/AppShell';
import { TodayView } from './views/TodayView';
import { MyWeekView } from './views/MyWeekView';
import { SleepView } from './views/SleepView';
import { HabitsView } from './views/HabitsView';
import { StudyView } from './views/StudyView';
import { GoalsView } from './views/GoalsView';
import { NotesView } from './views/NotesView';
import { CoachesView } from './views/CoachesView';
import { MeView } from './views/MeView';

const PlannerViewport: React.FC = () => {
  const { activeSection } = usePlanner();
  return (
    <AppShell>
      {activeSection === 'today' ? (
        <TodayView />
      ) : activeSection === 'week' ? (
        <MyWeekView />
      ) : activeSection === 'sleep' ? (
        <SleepView />
      ) : activeSection === 'habits' ? (
        <HabitsView />
      ) : activeSection === 'study' ? (
        <StudyView />
      ) : activeSection === 'goals' ? (
        <GoalsView />
      ) : activeSection === 'notes' ? (
        <NotesView />
      ) : activeSection === 'coaches' ? (
        <CoachesView />
      ) : (
        <MeView />
      )}
    </AppShell>
  );
};

export function App(): React.ReactElement {
  return (
    <MotionConfig reducedMotion="user">
      <PlannerProvider>
        <PlannerViewport />
      </PlannerProvider>
    </MotionConfig>
  );
}

export default App;
