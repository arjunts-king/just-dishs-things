import React from 'react';
import { MotionConfig } from 'framer-motion';
import { PlannerProvider, usePlanner } from './store/PlannerContext';
import { AppShell } from './components/layout/AppShell';
import { SectionPreview } from './components/layout/SectionPreview';
import { TodayView } from './views/TodayView';
import { MyWeekView } from './views/MyWeekView';
import { SleepView } from './views/SleepView';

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
      ) : (
        <SectionPreview section={activeSection} />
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
