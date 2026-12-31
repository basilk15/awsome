import { useState } from 'react';
import Icon from './Icon.jsx';
import { compareFields } from './liveSnapshots.mjs';
import styles from '../styles/Home.module.css';

function propertySet(row, data, links) {
  return {
    type: row.type, resourceId: row.id, region: row.region, 'Connections': links,
    ...(Object.keys(data.details || {}).length ? { details: data.details } : {})
  };
}

function Value({ value }) {
  if (value === undefined) return <i>Not recorded</i>;
  return typeof value === 'string' && value ? value : JSON.stringify(value);
}

export default function ResourceComparison({ left, right, nodeById, index, onInspect, onShow, context }) {
  const [diffOnly, setDiffOnly] = useState(false);
  const a = nodeById.get(left.graphId);
  const b = nodeById.get(right.graphId);
  const fields = compareFields(
    propertySet(left, a, index.get(left.graphId).length),
    propertySet(right, b, index.get(right.graphId).length)
  );
  const changes = fields.filter(field => field.different);
  const visible = diffOnly ? changes : fields;

  function exportComparison() {
    const report = {
      version: 1, profile: context.profile, capturedAt: context.loadedAt, origin: context.origin,
      resources: [left, right].map(({ name, graphId }) => ({ name, graphId })),
      properties: fields.map(({ label, before, after, different }) => ({ label, left: before, right: after, different }))
    };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    link.download = 'awsome-resource-comparison.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return <>
    <div className={styles.coverageHeading}>
      <h3>{changes.length} of {fields.length} properties differ</h3>
      <label><input type="checkbox" checked={diffOnly} onChange={e => setDiffOnly(e.target.checked)}/> Differences only</label>
    </div>
    <table className={styles.compareTable}>
      <thead><tr><th scope="col">Property</th>
        {[left, right].map(row => <th key={row.graphId} scope="col">
          <button type="button" title="Inspect on canvas" onClick={() => onInspect(nodeById.get(row.graphId))}>
            {row.name} <Icon name="arrowRight" size={14}/>
          </button>
        </th>)}
      </tr></thead>
      <tbody>
        {visible.map(field => <tr key={field.key} data-different={field.different}>
          <th scope="row">{field.label}</th>
          <td><Value value={field.before}/></td>
          <td><Value value={field.after}/></td>
        </tr>)}
        {!visible.length && <tr><td colSpan="3">No differences in recorded properties.</td></tr>}
      </tbody>
    </table>
    <div className={styles.actionsGroup}>
      <button type="button" className={styles.primaryBtn} onClick={() => onShow('Compared resources', [left.graphId, right.graphId])}>
        <Icon name="network"/>Show on canvas
      </button>
      <button type="button" className={styles.secondaryBtn} onClick={exportComparison}>
        <Icon name="download"/>Export full comparison
      </button>
    </div>
  </>;
}
