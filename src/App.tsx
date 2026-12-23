import React, { useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { PlannerProvider, usePlanner } from './store/PlannerContext';
import { AppShell } from './components/layout/AppShell';
import { GalaxyIntro } from './components/intro/GalaxyIntro';
import { GenieAssistant } from './components/genie/GenieAssistant';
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
  const [showIntro, setShowIntro] = useState(true);

  return (
    <MotionConfig reducedMotion="user">
      <PlannerProvider>
        <motion.div
          initial={false}
          animate={showIntro ? { scale: 0.96, opacity: 0.3 } : { scale: 1, opacity: 1 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <PlannerViewport />
        </motion.div>
        {!showIntro && <GenieAssistant />}
        {showIntro && <GalaxyIntro onComplete={() => setShowIntro(false)} />}
      </PlannerProvider>
    </MotionConfig>
  );
}

export default App;
