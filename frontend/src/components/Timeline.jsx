import { useMemo, useState } from 'react';
import { byTime, formatDay, formatTime, SOURCES, sourceLabel } from '../format.js';
import { usePaged } from './ShowMore.jsx';
import SourceIcon from './SourceIcon.jsx';
import { Empty } from './States.jsx';

const FLAGGED = 'flagged';
const KINDS = { phishing_email: 'Fake helpdesk email', phishing_click: 'Link clicked', report: 'Reported by staff' };

/** @param flagged Map of event_id to the alert IDs that include it */
export default function Timeline({ events, flagged }) {
  const [filter, setFilter] = useState('all');
  const sorted = useMemo(() => [...events].sort(byTime), [events]);

  const matches = (key) => sorted.filter((e) =>
    key === 'all' || (key === FLAGGED ? flagged.has(e.event_id) : e.source === key));
  const present = new Set(sorted.map((e) => e.source));
  const sources = [...new Set([...Object.keys(SOURCES).filter((s) => present.has(s)), ...present])];
  const chips = [['all', 'All'], [FLAGGED, 'In an alert'], ...sources.map((s) => [s, sourceLabel(s)])];

  // The first page always reaches the phishing events, because the case turns on them.
  const lastPhishing = sorted.findLastIndex((e) => KINDS[e.kind]);
  const { visible, more } = usePaged(matches(filter), Math.max(40, lastPhishing + 5));
  const days = new Map();
  for (const e of visible) {
    const day = formatDay(e.timestamp);
    days.set(day, [...(days.get(day) ?? []), e]);
  }

  return (
    <>
      <div className="chips" role="group" aria-label="Filter the timeline">
        {chips.map(([key, label]) => (
          <button key={key} type="button" className="chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {key in SOURCES && <SourceIcon source={key} />}{label} <span>{matches(key).length}</span>
          </button>
        ))}
      </div>
      {visible.length === 0 && <Empty>No events match this filter.</Empty>}
      {[...days].map(([day, list]) => (
        <section key={day} className="day">
          <h3 className="day-name">{day}</h3>
          <ol className="timeline">
            {list.map((e) => {
              const alertIds = flagged.get(e.event_id);
              return (
                <li key={`${e.event_id} ${e.kind ?? ''}`} className={alertIds ? 'event event-flagged' : 'event'} data-guide={e.kind === 'phishing_email' ? 'phishing-event' : undefined}>
                  <time dateTime={e.timestamp}>{formatTime(e.timestamp)}</time>
                  <span className="event-icon" title={sourceLabel(e.source)}><SourceIcon source={e.source} /></span>
                  <div className="event-text">
                    <p>{e.description}</p>
                    <p className="event-meta">
                      {sourceLabel(e.source)}, {e.event_id}, {e.employee_id}
                      {KINDS[e.kind] && <strong>{KINDS[e.kind]}</strong>}
                      {alertIds && <strong>In {alertIds.join(', ')}</strong>}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {more}
    </>
  );
}
