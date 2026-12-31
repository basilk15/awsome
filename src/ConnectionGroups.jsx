import { useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { connectionGroups } from './topologyAnalysis.mjs';
import styles from '../styles/Home.module.css';

export default function ConnectionGroups({ index, byId, onShow }) {
  const [limit, setLimit] = useState(20);
  const groups = useMemo(() => connectionGroups(index), [index]);
  const isolated = groups.filter(group => !group.edges).map(group => group.ids[0]);
  const connected = groups.length - isolated.length;
  return <>
    <p>Resources in each group are linked by recorded relationships in either direction. This view uses the full scan.</p>
    <div className={styles.groupStats}>
      <div><strong>{connected}</strong>Connected groups</div>
      <div><strong>{groups[0]?.ids.length ?? 0}</strong>Largest group size</div>
      <div><strong>{isolated.length}</strong>Isolated resources</div>
    </div>
    {isolated.length > 0 && <button type="button" className={styles.secondaryBtn}
      onClick={() => onShow('Isolated resources', isolated)}><Icon name="network"/>Show all isolated resources</button>}
    <h3>Groups by size</h3>
    {groups.slice(0, limit).map(({ ids, edges }) => {
      const first = byId.get(ids[0]);
      const regions = new Set(ids.map(id => byId.get(id).region).filter(Boolean));
      return <button type="button" key={ids[0]} className={styles.groupRow} onClick={() => onShow(first.name, ids)}>
        <i style={{ background: first.color }}/>
        <span>{first.name}{ids.length > 1 && ` and ${ids.length - 1} more`}
          <small>{regions.size > 1 ? regions.size + ' regions' : first.region} · {edges} {edges === 1 ? 'connection' : 'connections'}</small>
        </span>
        <span>Show on canvas</span><Icon name="arrowRight"/>
      </button>;
    })}
    {groups.length > limit && <button className={styles.secondaryBtn} type="button" onClick={() => setLimit(limit + 20)}>Show more groups</button>}
  </>;
}
