import { useCallback, useMemo, useState } from 'react';
import { CORRECT } from '../../demo/scoring.js';
import { EMPLOYEE_DIRECTORY } from '../../demo/suspects.js';
import { campaignReport } from '../../story/campaignStats.js';
import { FINALE_ACTS } from '../../story/openingActs.js';
import { CHARS } from '../../story/pixel/filmChars.js';
import Credits from '../../story/Credits.jsx';
import ScriptedScene from '../../story/ScriptedScene.jsx';

/** Whoever leaked the price plan in Checkpoint 1 (CASE-001): their first name and the cutscene character that plays them. */
function checkpoint1Culprit() {
  const name = EMPLOYEE_DIRECTORY[CORRECT['CASE-001']?.employee_id]?.name ?? 'Ryan Howard';
  const first = name.split(' ')[0];
  const char = CHARS[first.toLowerCase()] ? first.toLowerCase() : 'ryan';
  return { first, char };
}

/** Case Closed: plays after Checkpoint 4, the Vault. Michael thanks Pam and the whole office, Jim shows the score card, then the credits roll and it is back to the start page. */
export default function Finale({ onDone }) {
  const acts = useMemo(() => {
    const { first, char } = checkpoint1Culprit();
    const fill = (s) => s?.replaceAll('{culprit}', first);
    const report = campaignReport(); // the score card: what the player did in this campaign
    return FINALE_ACTS.map((a) => (a.shot === 'scoreNote'
      ? { ...a, lines: report.card, text: report.text }
      : { ...a, char: a.char === 'culprit' ? char : a.char, who: fill(a.who), text: fill(a.text) }));
  }, []);
  const [rolling, setRolling] = useState(false);
  const finish = useCallback(() => (onDone ? onDone() : window.location.assign('#/start')), [onDone]);
  return rolling ? <Credits onDone={finish} /> : <ScriptedScene acts={acts} onDone={() => setRolling(true)} />;
}
