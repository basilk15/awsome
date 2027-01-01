import { useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { rankRemovals } from './topologyAnalysis.mjs';
import styles from '../styles/Home.module.css';
import rankingStyles from './RemovalRanking.module.css';

export default function RemovalRanking({ index, anchor, selected, byId, captions, incompleteInventory, onSelect, onDownload }) {
  const [limit, setLimit] = useState(25);
  const list = useRef(null);
  const ranking = useMemo(() => rankRemovals(index, anchor), [index, anchor]);
  const affected = useMemo(() => ranking.filter(item => item.disconnected > 0), [ranking]);
  const name = byId.get(anchor).name;

  function showMore() {
    setLimit(limit + 25);
    requestAnimationFrame(() => list.current?.children[limit]?.querySelector('button')?.focus());
  }

  return <section className={rankingStyles.ranking} aria-label="Removal impact">
    <div className={styles.coverageHeading}>
      <h3>Removal impact</h3>
      {ranking.length > 0 && <button type="button" className={styles.secondaryBtn} onClick={() => onDownload(ranking)}>
        <Icon name="download"/>Download ranking
      </button>}
    </div>
    <p role="status">{!ranking.length ? `${name} has no recorded connections to other resources.`
      : !affected.length ? `No single removal disconnects other resources from ${name}.`
      : `${affected.length} of ${ranking.length} removals would disconnect other resources from ${name}. Select a row to simulate it.`}</p>
    {incompleteInventory && <p>Missing connections can change these results.</p>}
    {affected.length > 0 && <ol ref={list} className={rankingStyles.list}>
      {affected.slice(0, limit).map(({ id, disconnected }) => {
        const row = byId.get(id);
        return <li key={id}>
          <button type="button" onClick={() => onSelect(id)} aria-current={selected === id ? 'true' : undefined}>
            <span>{row.name}<small>{[row.type, captions.get(id)].filter(Boolean).join(' · ')}</small></span>
            <span className={rankingStyles.track} aria-hidden="true">
              <span style={{ width: `${100 * disconnected / affected[0].disconnected}%` }}/>
            </span>
            <span className={rankingStyles.count}><strong>{disconnected}</strong> disconnected</span>
            <Icon name="chevronRight"/>
          </button>
        </li>;
      })}
    </ol>}
    {affected.length > limit && <button type="button" className={styles.secondaryBtn} onClick={showMore}>Show more removals</button>}
  </section>;
}
