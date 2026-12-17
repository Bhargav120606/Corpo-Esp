import EvidenceChain from '../components/EvidenceChain.jsx';
import { Resource } from '../components/States.jsx';
import { useResource } from '../DataContext.jsx';
import Dialog from './Dialog.jsx';
import { useStory } from './StoryContext.jsx';

/** The evidence chain of a case in a window. Verifying it here counts towards the final call. */
export default function Locker({ id, onClose }) {
  const { update } = useStory();
  const found = useResource((api) => api.caseById(id), [id]);
  return (
    <Dialog file="evidence-locker.sha256" title={`Evidence for ${id}`} onClose={onClose}>
      <Resource from={found} what="the evidence">
        {(c) => <EvidenceChain caseId={id} evidence={c.evidence} onVerified={() => update(id, { verified: true })} />}
      </Resource>
    </Dialog>
  );
}
