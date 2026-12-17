import Avatar from '../components/Avatar.jsx';

/** Photo cards to pick one person. Used by the corkboard and the logs. */
export default function PersonList({ people, picked, onPick }) {
  return (
    <div className="picks" role="group" aria-label="People">
      {people.map((p) => (
        <button key={p.id} type="button" className="pick" aria-pressed={p.id === picked} onClick={() => onPick(p.id)}>
          <Avatar id={p.id} head />
          <span><strong>{p.name}</strong>{p.role}</span>
        </button>
      ))}
    </div>
  );
}
