import CaseReplay from '../../components/CaseReplay.jsx';
import { Resource } from '../../components/States.jsx';
import { headline } from '../../format.js';
import { useStory } from '../../story/StoryContext.jsx';
import StoryShell from '../../story/StoryShell.jsx';
import { useCase } from '../../story/useCase.js';

export default function Replay({ route }) {
  const found = useCase(route.id);
  const { update } = useStory();
  return (
    <StoryShell caseId={route.id} title={found.data ? headline(found.data.c) : 'Case replay'}>
      <Resource from={found} what="the replay">
        {({ c, flagged, names }) => (
          <>
            <CaseReplay events={c.timeline} evidence={c.evidence} flagged={flagged} names={names} onFinish={() => update(c.case_id, { replayed: true })} />
            <p className="story-next">
              <a className="button button-main" href={`#/os/notepad/${encodeURIComponent(c.case_id)}`}>Make the final call</a>
              <span>The replay shows what each account did. It cannot show whose hands were on the keyboard.</span>
            </p>
          </>
        )}
      </Resource>
    </StoryShell>
  );
}
