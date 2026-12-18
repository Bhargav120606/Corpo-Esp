import { lazy, Suspense } from 'react';
import { EMPLOYEE_DIRECTORY } from '../../demo/suspects.js';
import { CHAPTERS, playChapter } from '../../story/campaign.js';
import { CHAPTER_1_ACTS, CHAPTER_2_ACTS } from '../../story/openingActs.js';
import { PamCutscene, WebcamPam } from '../../story/PamMissionUi.jsx';
import ScriptedScene from '../../story/ScriptedScene.jsx';
import '../../styles/admin.css';

const BossScene = lazy(() => import('./Cutscene.jsx').then((m) => ({ default: m.BossScene })));
const BossCall = lazy(() => import('./Decide.jsx').then((m) => ({ default: m.BossCall })));
const Reveal = lazy(() => import('./Reveal.jsx'));
const Finale = lazy(() => import('./Finale.jsx'));
const Infection = lazy(() => import('../../os/Infection.jsx'));
const Credits = lazy(() => import('../../story/Credits.jsx'));
const loadFailShots = () => import('./Reveal.jsx').then((m) => m.failShots);

// The Checkpoint 1 table, for the reveal previews: Ryan is the one who leaked.
const PREVIEW_CASE = { case_id: 'CASE-001' };
const PREVIEW_CAST = ['E007', 'E008', 'E002', 'E003'].map((id) => ({ employee_id: id, ...EMPLOYEE_DIRECTORY[id] }));
const CULPRIT = 'E007';
const WRONG_PICK = 'E008';

const FailReveal = lazy(async () => {
  const failShots = await loadFailShots();
  return { default: ({ onDone }) => <Reveal c={PREVIEW_CASE} cast={PREVIEW_CAST} culpritId={WRONG_PICK} shots={failShots(PREVIEW_CAST, WRONG_PICK)} label="The wrong person is named" onDone={onDone} /> };
});

/** Every cutscene in the game. `play` draws it; onDone brings the admin page back. */
const CUTSCENES = [
  { id: 'ch1-opening', checkpoint: 1, name: 'Dwight and the stapler in jello', where: 'Opens Checkpoint 1', play: (done) => <ScriptedScene acts={CHAPTER_1_ACTS} onDone={done} /> },
  { id: 'ch1-boss', checkpoint: 1, name: 'Michael: the stock crash', where: 'Right after the jello film', play: (done) => <BossScene onDone={done} /> },
  { id: 'decide-call', checkpoint: 1, name: 'Michael: time to decide', where: 'Before the coffee table', play: (done) => <BossCall onDone={done} /> },
  { id: 'reveal', checkpoint: 1, name: 'The reveal: "I am the spy"', where: 'Right call at the coffee table', play: (done) => <Reveal c={PREVIEW_CASE} cast={PREVIEW_CAST} culpritId={CULPRIT} onDone={done} /> },
  { id: 'fail', checkpoint: 1, name: 'Wrong call: the campaign is lost', where: 'Wrong call at the coffee table', play: (done) => <FailReveal onDone={done} /> },
  { id: 'ch2-film', checkpoint: 2, name: 'Pam and Jim film', where: 'Opens Checkpoint 2', play: (done) => <ScriptedScene acts={CHAPTER_2_ACTS} onDone={done} /> },
  { id: 'infection', checkpoint: 2, name: 'Spyware infection', where: 'After the spam is submitted', play: (done) => <Infection onDone={done} /> },
  { id: 'ch3-webcam', checkpoint: 3, name: 'Pam on her webcam', where: 'Opens Checkpoint 3', play: (done) => <WebcamPam onDone={done} /> },
  { id: 'ch3-call', checkpoint: 3, name: 'Michael calls Pam over', where: 'After the webcam', play: (done) => <PamCutscene onDone={done} /> },
  { id: 'finale', checkpoint: 'End', name: 'Case Closed, the score card and the credits', where: 'After Checkpoint 4', play: (done) => <Finale onDone={done} /> },
  { id: 'credits', checkpoint: 'End', name: 'Credits only', where: 'The very end', play: (done) => <Credits onDone={done} /> },
];

// Pages that are not in the campaign order but still exist.
const EXTRA_PAGES = []; // e.g. { name, href, note }

const backToAdmin = () => { window.location.hash = '#/admin'; };

/** The admin page: jump to any checkpoint, or play any cutscene on its own. #/admin/<cutscene id> plays one. */
export default function Admin({ route }) {
  const scene = CUTSCENES.find((s) => s.id === route.id);
  if (scene) {
    return (
      <div className="admin-play">
        <Suspense fallback={<p className="admin-loading">Loading the cutscene...</p>}>{scene.play(backToAdmin)}</Suspense>
        <a className="button admin-back" href="#/admin">Back to admin</a>
      </div>
    );
  }

  return (
    <main className="admin">
      <header className="admin-head">
        <div>
          <p className="admin-kicker">Admin</p>
          <h1>Checkpoints and cutscenes</h1>
          <p>Open any part of the game directly, without playing the ones before it.</p>
        </div>
        <a className="button" href="#/start">Home</a>
      </header>

      <section aria-labelledby="admin-cp">
        <h2 id="admin-cp">Checkpoints</h2>
        <ol className="admin-grid">
          {CHAPTERS.map((ch, i) => (
            <li key={ch.href} className="admin-card">
              <span className="admin-tag">{ch.ending ? 'Ending' : `Checkpoint ${i + 1}`}</span>
              <strong>{ch.name}</strong>
              <code>{ch.href}</code>
              <div className="admin-actions">
                <button type="button" className="button button-main" onClick={() => playChapter(i)}>Play from here</button>
                <a className="button" href={ch.href} onClick={() => ch.onOpen?.()}>Open</a>
              </div>
            </li>
          ))}
          {EXTRA_PAGES.map((p) => (
            <li key={p.href} className="admin-card admin-card-extra">
              <span className="admin-tag">{p.note}</span>
              <strong>{p.name}</strong>
              <code>{p.href}</code>
              <div className="admin-actions"><a className="button" href={p.href}>Open</a></div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="admin-cuts">
        <h2 id="admin-cuts">Cutscenes</h2>
        <ol className="admin-grid">
          {CUTSCENES.map((s) => (
            <li key={s.id} className="admin-card">
              <span className="admin-tag">{typeof s.checkpoint === 'number' ? `Checkpoint ${s.checkpoint}` : s.checkpoint}</span>
              <strong>{s.name}</strong>
              <span className="admin-where">{s.where}</span>
              <div className="admin-actions"><a className="button button-main" href={`#/admin/${s.id}`}>Play</a></div>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
