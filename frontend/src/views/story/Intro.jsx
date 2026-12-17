import { useResource } from '../../DataContext.jsx';
import { Loading } from '../../components/States.jsx';
import { useTypewriter } from '../../story/useTypewriter.js';

// Used when the API has no story yet, so the intro always opens.
const FALLBACK = {
  company: 'Dunder Mifflin',
  operation: 'Operation Paper Cut',
  hook: 'A rival, PaperPlex, knew our prices before the bid was even opened. Someone leaked the price plan. Find out who.',
};

export default function Intro() {
  const story = useResource((api) => api.story());
  return (
    <main className="intro">
      {story.status === 'loading' ? <Loading what="the case" /> : <Briefing story={story.data?.hook ? story.data : FALLBACK} />}
    </main>
  );
}

const price = (n) => `Rs ${Number(n).toFixed(2)}`;

function Briefing({ story }) {
  const [text, done, skip] = useTypewriter(story.hook);
  const bid = story.lost_bid;
  return (
    <div className="intro-inner">
      <p className="intro-kicker">{story.company} internal memo</p>
      <h1>{story.operation}</h1>
      <p className="intro-hook" aria-hidden="true">{text}{!done && <span className="cursor" />}</p>
      <p className="sr-only">{story.hook}</p>
      <div className={`intro-bid ${done ? 'shown' : ''}`} aria-hidden={!done}>
        {bid && (
          <>
            <p><span>Our price per ream</span><strong>{price(bid.our_price_per_ream)}</strong></p>
            <p><span>PaperPlex price</span><strong className="intro-lost">{price(bid.their_price_per_ream)}</strong></p>
          </>
        )}
      </div>
      <div className="intro-actions">
        <a className="button button-main" href="#/os">Start investigation</a>
        {!done && <button type="button" className="button" onClick={skip}>Skip text</button>}
        <a className="intro-classic" href="#/overview">Open classic view</a>
        <a className="intro-classic" href="#/start">All problem statements</a>
      </div>
      <p className="intro-note">All people and data are made up. Persons of interest are leads for human review, not verdicts.</p>
    </div>
  );
}
