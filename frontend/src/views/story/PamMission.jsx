import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react';
import { getMission, setStage, startMission, subscribeMission } from '../../story/pamMission.js';
import { PamCutscene } from '../../story/PamMissionUi.jsx';

const Desktop = lazy(() => import('../../os/Desktop.jsx'));

/**
 * Checkpoint 3, part 1: Pam on her computer, Michael's call, the briefing, then the desktop with Send Message.
 * Start opens a new run each time. A reload of this page keeps the place.
 */
export default function PamMission() {
  const mission = useSyncExternalStore(subscribeMission, getMission);

  useEffect(() => {
    if (!getMission()) startMission();
  }, []);

  if (!mission) return null;
  if (mission.stage === 'cutscene') return <PamCutscene onDone={() => setStage('guide')} />;
  return (
    <Suspense fallback={null}>
      <Desktop route={{ view: 'os' }} mission />
    </Suspense>
  );
}
