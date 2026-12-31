import { useMemo, useState } from 'react';
import Icon from '../Icon.jsx';
import { planningServiceByKey } from './services.mjs';
import styles from '../../styles/Home.module.css';

export default function PlanSummary({ nodes, edges, onChoose, renderServiceIcon }) {
  const [filter, setFilter] = useState('all');
  const [limit, setLimit] = useState(15);
  const { counts, isolated, noted } = useMemo(() => {
    const counts = new Map(nodes.map(node => [node.id, 0]));
    for (const { source, target } of edges) {
      counts.set(source, counts.get(source) + 1);
      if (source !== target) counts.set(target, counts.get(target) + 1);
    }
    return {
      counts,
      isolated: nodes.filter(node => !counts.get(node.id)),
      noted: nodes.filter(node => node.note)
    };
  }, [nodes, edges]);
  const rows = filter === 'all' ? nodes : filter === 'notes' ? noted : isolated;
  return <section className={styles.planSummary}>
    <h2>Plan overview</h2>
    <div>
      <span><strong>{nodes.length}</strong>Services</span>
      <span><strong>{edges.length}</strong>Connections</span>
    </div>
    <label className={styles.analysisField}>
      <select aria-label="Filter plan services" value={filter} onChange={event => { setFilter(event.target.value); setLimit(15); }}>
        <option value="all">All services ({nodes.length})</option>
        <option value="isolated">Unconnected ({isolated.length})</option>
        <option value="notes">With notes ({noted.length})</option>
      </select>
    </label>
    {rows.slice(0, limit).map(node => <button type="button" key={node.id} title={node.name} onClick={() => onChoose(node)}>
      {renderServiceIcon(node.serviceKey)}
      <span><strong>{node.name}</strong><small>{filter === 'notes' ? node.note : planningServiceByKey.get(node.serviceKey)?.name}</small></span>
      {node.note && <Icon name="note" size={14}/>}
      <small>{counts.get(node.id)}</small>
    </button>)}
    {!rows.length && <p>{filter === 'notes' ? 'Select a service to add notes.' : 'Every service has a connection.'}</p>}
    {rows.length > limit && <button type="button" onClick={() => setLimit(limit + 15)}>Show more services</button>}
  </section>;
}
