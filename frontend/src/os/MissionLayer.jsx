import { useEffect, useSyncExternalStore } from 'react';
import { GUIDE_LINES, getMission, setStage, startMission, subscribeMission, TO_BRANCH } from '../story/pamMission.js';
import { ContinueButton } from '../story/Campaign.jsx';
import { PamGuide, WebcamPam } from '../story/PamMissionUi.jsx';

const REPLY_AFTER_MS = 5000; // how long the branch takes to answer

/** Everything Pam's mission adds on top of the desktop: her webcam, her speech bubble and the reply arriving. */
export default function MissionLayer({ open, toast }) {
  const mission = useSyncExternalStore(subscribeMission, getMission);
  const stage = mission?.stage;

  // After the message is delivered, the branch answers a few seconds later.
  useEffect(() => {
    if (stage !== 'sent') return undefined;
    const timer = setTimeout(() => {
      setStage('arrived');
      toast({
        tone: 'good',
        title: 'New message. ',
        text: `The ${TO_BRANCH.short} replied.`,
        action: { label: 'Open Send Message', run: () => open('sendmsg') },
      });
    }, REPLY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [stage, open, toast]);

  if (stage === 'webcam') return <WebcamPam onDone={() => setStage('cutscene')} />;

  const openApp = <button type="button" className="button button-main" onClick={() => open('sendmsg')}>Open Send Message</button>;
  if (stage === 'guide') return <PamGuide text={GUIDE_LINES.guide}>{openApp}</PamGuide>;
  if (stage === 'sent') return <PamGuide text={GUIDE_LINES.sent} />;
  if (stage === 'arrived') return <PamGuide text={GUIDE_LINES.arrived}>{openApp}</PamGuide>;
  if (stage === 'done') {
    return (
      <PamGuide text={GUIDE_LINES.done}>
        <ContinueButton from={3} />
        <button type="button" className="button" onClick={() => startMission()}>Play again</button>
      </PamGuide>
    );
  }
  return null;
}
