import { useMemo } from 'react';
import { useResource } from '../DataContext.jsx';

/** A case plus what the story screens need from its alerts. Falls back to the first case when id is omitted. */
export function useCase(id) {
  const found = useResource(async (api) => {
    let targetId = id;
    if (!targetId) {
      const list = await api.cases();
      targetId = list[0]?.case_id;
    }
    if (!targetId) return null;
    const [c, alerts] = await Promise.all([api.caseById(targetId), api.alerts()]);
    return { c, alerts: alerts.filter((a) => c.alert_ids.includes(a.alert_id)) };
  }, [id]);

  const data = useMemo(() => {
    if (!found.data) return undefined;
    const { c, alerts } = found.data;
    // Model alerts can flag a whole ordinary day. Rule alerts point at exact events, so prefer them.
    const exact = alerts.filter((a) => a.detector_type === 'rule');
    return {
      c,
      flagged: new Set((exact.length ? exact : alerts).flatMap((a) => a.event_ids)),
      names: new Map(c.persons_of_interest.map((p) => [p.employee_id, p.name])),
    };
  }, [found.data]);

  return { ...found, data };
}
