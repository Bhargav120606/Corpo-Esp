import Avatar from '../components/Avatar.jsx';

/** Photo cards to pick one person. checked lists the people who are done. */
export default function PersonList({ people, picked, checked = [], onPick }) {
  return (
    <div className="picks" role="group" aria-label="People">
      {people.map((p) => (
        <button key={p.id} type="button" className="pick" aria-pressed={p.id === picked} onClick={() => onPick(p.id)}>
          <Avatar id={p.id} head />
          <span><strong>{p.name}</strong>{p.role}{checked.includes(p.id) && <em>Checked</em>}</span>
        </button>
      ))}
    </div>
  );
}
