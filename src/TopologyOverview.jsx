import styles from '../styles/Home.module.css';
import { getLiveTopologyNodeType } from './liveTopologyFilter.mjs';
import { inventoryResourceId } from './resourceInventory.mjs';

export default function TopologyOverview({
  graph, counts, services, selectedTypes, toggleType, pins, onSelect, onUnpin, visible, filtered
}) {
  const groups = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const pinned = graph.nodes.filter(({ data }) => pins.has(data.id));
  return <section className={styles.overview}>
    <h2>Topology overview</h2>
    <div className={styles.metrics}>
      <div><strong>{visible.nodes.length}</strong>Resources</div>
      <div><strong>{visible.edges.length}</strong>Connections</div>
    </div>
    {filtered && <p>Showing matches from {graph.nodes.length} resources and {graph.edges.length} connections.</p>}
    <h3>Resource types <span>{groups.length}</span></h3>
    <div className={styles.distribution} aria-hidden="true">
      {groups.map(([type, count]) => <i key={type} style={{ flex: count, background: services[type]?.fallbackColor || 'var(--muted)' }} />)}
    </div>
    <div className={styles.typeRows} role="group" aria-label="Filter topology by resource type">
      {groups.map(([type, count]) => {
        const service = services[type];
        return <button type="button" key={type} onClick={() => toggleType(type)}
          aria-pressed={selectedTypes.includes(type)}>
          <i style={{ background: service?.fallbackColor || 'var(--muted)' }} />
          <span>{service?.heading || type}</span><strong>{count}</strong>
        </button>;
      })}
    </div>
    <h3>Pinned resources <span>{pins.size}</span></h3>
    {pinned.length ? pinned.map(({ data }) => (
      <div className={styles.pinRow} key={data.id}>
        <button type="button" onClick={() => onSelect(data)} title="Show resource and clear conflicting filters">
          <strong>{data.label || inventoryResourceId(data)}</strong>
          <small>{services[getLiveTopologyNodeType(data)]?.heading} · {inventoryResourceId(data)}</small>
        </button>
        <button type="button" aria-label={`Unpin ${data.label || inventoryResourceId(data)}`} onClick={() => onUnpin(data.id)}>×</button>
      </div>
    )) : <p>Select a resource and pin it here for quick access during this scan.</p>}
  </section>;
}
