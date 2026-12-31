import styles from '../styles/Home.module.css';
import Icon from './Icon.jsx';
import { getLiveTopologyNodeType } from './liveTopologyFilter.mjs';
import { inventoryResourceId } from './resourceInventory.mjs';
import { serviceSymbol } from './topologyCard.mjs';

function ResourceChart({ groups, services, total }) {
  let offset = 0;
  return <div className={styles.resourceChart}>
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {groups.map(([type, count]) => {
        const start = offset;
        const percent = count / total * 100;
        offset += percent;
        const gap = groups.length === 1 ? 0 : Math.min(percent / 5, 0.85);
        return <circle key={type} cx="50" cy="50" r="44" pathLength="100" fill="none" strokeWidth="11"
          stroke={services[type]?.fallbackColor || 'var(--muted)'} strokeDasharray={`${percent - gap} 100`}
          strokeDashoffset={-start} />;
      })}
    </svg>
    <strong>{total}</strong>Resources
  </div>;
}

export default function TopologyOverview({
  graph, counts, services, selectedTypes, toggleType, pins, onSelect, onUnpin, visible, filtered, onCollapse
}) {
  const groups = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const pinned = graph.nodes.filter(({ data }) => pins.has(data.id));
  return <section className={styles.overview}>
    <div className={styles.inspectorHeader}>
      <h2>Topology overview</h2>
      <button type="button" className={styles.quietBtn} aria-label="Hide overview" title="Hide overview" onClick={onCollapse}>
        <Icon name="panel" size={17}/>
      </button>
    </div>
    <div className={styles.metrics}>
      <ResourceChart groups={groups} services={services} total={graph.nodes.length}/>
      <div>
        <div><strong>{graph.edges.length}</strong> Connections</div>
        <div><strong>{groups.length}</strong> Resource types</div>
      </div>
    </div>
    {filtered && <p>{visible.nodes.length} resources and {visible.edges.length} connections match your filters.</p>}
    <h3>Resource types {selectedTypes.length > 0 && <button type="button" onClick={() => selectedTypes.forEach(toggleType)}>Reset</button>}</h3>
    <div className={styles.typeRows} role="group" aria-label="Filter topology by resource type">
      {groups.map(([type, count]) => {
        const service = services[type];
        const color = service?.fallbackColor || '#65708b';
        return <button type="button" key={type} onClick={() => toggleType(type)}
          title={`Filter by ${service?.heading || type}`} aria-pressed={selectedTypes.includes(type)}>
          <img width="24" height="24" alt="" src={serviceSymbol(type, color)} />
          {service?.heading || type}
          <strong>{count}</strong>
          {selectedTypes.includes(type) && <Icon name="check" size={14}/>}
        </button>;
      })}
    </div>
    <h3><Icon name="pin" size={16} />Pinned resources <span>{pins.size}</span></h3>
    {pinned.length ? pinned.map(({ data }) => (
      <div className={styles.pinRow} key={data.id}>
        <button type="button" onClick={() => onSelect(data)} title="Show resource and clear conflicting filters">
          <strong>{data.label || inventoryResourceId(data)}</strong>
          <small>{services[getLiveTopologyNodeType(data)]?.heading} · {data.region} · {inventoryResourceId(data)}</small>
        </button>
        <button type="button" aria-label={`Unpin ${data.label || inventoryResourceId(data)}`} onClick={() => onUnpin(data.id)}>×</button>
      </div>
    )) : <p>Pin a resource from its details to keep it within reach.</p>}
  </section>;
}
