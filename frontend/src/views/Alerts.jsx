import { useState } from 'react';
import { useResource } from '../DataContext.jsx';
import AlertsTable from '../components/AlertsTable.jsx';
import { Empty, Resource } from '../components/States.jsx';
import Window from '../components/Window.jsx';
import { DETECTORS, detectorLabel, SEVERITIES } from '../format.js';

const NONE = { severity: '', detector: '', employee: '' };

export default function Alerts({ query }) {
  const alerts = useResource((api) => api.alerts());
  const cases = useResource((api) => api.cases());
  const [filters, setFilters] = useState({ ...NONE, detector: new URLSearchParams(query).get('detector') ?? '' });

  // Alerts carry only an employee ID, so borrow names from the cases where we have them.
  const names = new Map((cases.data ?? []).filter((c) => c.top_person).map((c) => [c.top_person.employee_id, c.top_person.name]));

  return (
    <Window file="alerts.json" title="All alerts">
      <Resource from={alerts} what="alerts">
        {(list) => {
          if (!list.length) return <Empty>No alerts yet. Run the analysis from the Overview tab.</Empty>;
          const types = [...new Set([...Object.keys(DETECTORS), ...list.map((a) => a.detector_type)])];
          const employees = [...new Set(list.map((a) => a.employee_id))].sort();
          const shown = list.filter((a) =>
            (!filters.severity || a.severity === filters.severity)
            && (!filters.detector || a.detector_type === filters.detector)
            && (!filters.employee || a.employee_id === filters.employee));
          const select = (key, label, options) => (
            <label>{label}
              <select value={filters[key]} onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}>
                <option value="">All</option>
                {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            </label>
          );
          return (
            <>
              <div className="filters">
                {select('severity', 'Severity', SEVERITIES.map((s) => [s, s[0].toUpperCase() + s.slice(1)]))}
                {select('detector', 'Detector', types.map((t) => [t, detectorLabel(t)]))}
                {select('employee', 'Employee', employees.map((e) => [e, names.has(e) ? `${e} ${names.get(e)}` : e]))}
                <button type="button" className="button" disabled={!Object.values(filters).some(Boolean)} onClick={() => setFilters(NONE)}>Clear filters</button>
                <p role="status">Showing {shown.length} of {list.length}</p>
              </div>
              {shown.length ? <AlertsTable alerts={shown} names={names} /> : <Empty>No alerts match these filters.</Empty>}
            </>
          );
        }}
      </Resource>
    </Window>
  );
}
