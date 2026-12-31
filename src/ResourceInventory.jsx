import { useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { serviceSymbol } from './topologyCard.mjs';
import { getLiveTopologyNodeType } from './liveTopologyFilter.mjs';
import styles from '../styles/Home.module.css';

const PAGE_SIZE = 50;
const columns = [['name', 'Resource'], ['type', 'Type'], ['region', 'Region'], ['links', 'Links']];
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export default function ResourceInventory({ rows, selectedId, onSelect, pins, togglePin, counts, onAnalyze }) {
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState({ key: 'name', descending: false });
  const [pair, setPair] = useState([]);
  const scrollRef = useRef(null);
  const sortedRows = useMemo(() => rows.slice().sort((a, b) => {
    const order = sort.key === 'links' ? counts.get(a.graphId) - counts.get(b.graphId)
      : collator.compare(a[sort.key] || 'Unknown', b[sort.key] || 'Unknown');
    return (sort.descending ? -order : order) || collator.compare(a.name, b.name) || a.graphId.localeCompare(b.graphId);
  }), [rows, sort, counts]);
  const pageCount = Math.ceil(rows.length / PAGE_SIZE);
  const currentPage = Math.min(page, pageCount - 1);
  const start = currentPage * PAGE_SIZE;
  const goToPage = (pageIndex) => {
    setPage(pageIndex);
    scrollRef.current.scrollTop = 0;
  };
  const selected = pair.filter(item => rows.some(row => row.graphId === item.graphId));
  const ids = selected.map(row => row.graphId);
  return <div className={styles.inventoryView}>
    {selected.length > 0 && <div className={styles.inventorySelection}>
      <span>{selected.length === 1 ? 'Select one more resource' : selected.map(row => row.name).join('  ↔  ')}</span>
      {selected.length === 2 && <>
        <button type="button" className={styles.secondaryBtn} onClick={() => onAnalyze('compare', ...ids)}><Icon name="compare"/>Compare</button>
        <button type="button" className={styles.secondaryBtn} onClick={() => onAnalyze('path', ...ids)}><Icon name="route"/>Trace a path</button>
      </>}
      <button type="button" className={styles.quietBtn} onClick={() => setPair([])}>Clear selection</button>
    </div>}
    <div ref={scrollRef} className={styles.inventoryScroll} role="region" aria-label="Resource inventory table" tabIndex={0}>
      <table className={styles.inventoryTable}>
        <thead><tr><th aria-label="Select two resources" scope="col"/>
          {columns.map(([key, label]) => <th scope="col" key={key}
            aria-sort={sort.key === key ? (sort.descending ? 'descending' : 'ascending') : undefined}>
            <button type="button" className={styles.sortHeader} title={key === 'links' ? 'Connections in the full scan' : undefined} onClick={() => {
              setSort({ key, descending: key === sort.key && !sort.descending });
              goToPage(0);
            }}>{label}<span aria-hidden="true">{sort.key === key ? (sort.descending ? '↓' : '↑') : '↕'}</span></button>
          </th>)}
          <th aria-label="Pins" scope="col"/>
        </tr></thead>
        <tbody>{sortedRows.slice(start, start + PAGE_SIZE).map(row => {
          const checked = ids.includes(row.graphId);
          const pinned = pins.has(row.graphId);
          return <tr key={row.graphId} data-selected={checked || selectedId === row.graphId}>
            <td><input type="checkbox" aria-label={`Select ${row.name} · ${row.region}`} checked={checked}
              disabled={selected.length === 2 && !checked}
              onChange={() => setPair(checked ? selected.filter(item => item.graphId !== row.graphId) : [...selected, row])}/></td>
            <th scope="row"><button type="button" className={styles.inventoryResource} onClick={() => onSelect(row)}
              aria-current={selectedId === row.graphId ? 'true' : undefined} title={row.name}>
              <img src={serviceSymbol(getLiveTopologyNodeType({ id: row.graphId }), row.color || '#65708b')} width="32" height="32" alt=""/>
              <span><strong>{row.name}</strong>{row.id !== row.name && <small>{row.id}</small>}</span>
            </button></th>
            <td>{row.type}</td>
            <td>{row.region || 'Unknown'}</td>
            <td title="Connections in the full scan">{counts.get(row.graphId)}</td>
            <td><button type="button" className={styles.quietBtn} aria-pressed={pinned}
              aria-label={`${pinned ? 'Unpin' : 'Pin'} ${row.name}`} onClick={() => togglePin(row.graphId)}>
              <Icon name="pin"/>
            </button></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <div className={styles.inventoryPagination}>
      <span role="status">{start + 1}–{Math.min(start + PAGE_SIZE, rows.length)} of {rows.length} resources</span>
      {pageCount > 1 ? <>
        <button type="button" className={styles.secondaryBtn} disabled={!currentPage} onClick={() => goToPage(currentPage - 1)}>Previous</button>
        <button type="button" className={styles.secondaryBtn} disabled={currentPage === pageCount - 1} onClick={() => goToPage(currentPage + 1)}>Next</button>
      </> : <small>Choose two rows to compare or trace a path</small>}
    </div>
  </div>;
}
