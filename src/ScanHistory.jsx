import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { downloadBlob } from './download.mjs';
import { formatSavedScanTime, savedScanComparisonIssue } from './liveSnapshots.mjs';
import { historyCsv, scanSources } from './scanHistory.mjs';
import common from '../styles/Home.module.css';
import styles from './ScanHistory.module.css';

const shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const number = new Intl.NumberFormat();

function Trend({ items, selected, onChange }) {
  const [metric, setMetric] = useState('nodes');
  const label = metric === 'nodes' ? 'resources' : 'connections';
  const recent = items.slice(0, 12).reverse();
  const maximum = Math.max(1, ...recent.map(item => item[metric]));
  const first = recent[0];
  const last = recent.at(-1);

  return <section className={styles.trend} aria-label="Recent scans">
    <div className={styles.chartHeading}>
      <div role="group" aria-label="Trend metric">
        <button type="button" aria-pressed={metric === 'nodes'} onClick={() => setMetric('nodes')}>Resources</button>
        <button type="button" aria-pressed={metric === 'edges'} onClick={() => setMetric('edges')}>Connections</button>
      </div>
      <small>{recent.length === 1 ? '1 saved scan' : `Last ${recent.length} scans`}</small>
    </div>
    <div className={styles.bars}>
      {recent.map(item => {
        const title = `${formatSavedScanTime(item.capturedAt)} · ${item[metric]} ${label}${item.warnings ? ' · Incomplete scan' : ''}`;
        return <button type="button" key={item.id} aria-label={title} title={title}
          aria-pressed={item.id === selected.id} data-partial={Boolean(item.warnings)} onClick={() => onChange(item.id)}>
          <span>{number.format(item[metric])}</span>
          <i style={{ height: Math.max(3, item[metric] / maximum * 80) + '%' }}/>
        </button>;
      })}
    </div>
    <div className={styles.axis}>
      <span>{shortDate.format(Number(first.capturedAt))}</span>
      {first !== last && <span>{shortDate.format(Number(last.capturedAt))}</span>}
    </div>
  </section>;
}

export default function ScanHistory({ snapshots, displayed, onOpen, onCompare, onClose }) {
  const dialog = useRef(null);
  const table = useRef(null);
  const sources = useMemo(() => scanSources(snapshots), [snapshots]);
  const [sourceIndex, setSourceIndex] = useState(() =>
    Math.max(0, sources.findIndex(group => group.items.some(item => item.id === displayed?.id))));
  const [chosen, setChosen] = useState('');
  const [limit, setLimit] = useState(30);
  const { items } = sources[sourceIndex] ?? sources[0];
  const selected = items.find(item => item.id === chosen) ?? items.find(item => item.id !== displayed?.id) ?? items[0];
  const comparisonIssue = savedScanComparisonIssue(selected, displayed);
  const incomplete = items.some(item => item.warnings);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);

  function exportHistory() {
    downloadBlob(new Blob(['\uFEFF', historyCsv(items)], { type: 'text/csv;charset=utf-8' }), 'awsome-scan-history.csv');
  }

  return <dialog className={styles.dialog} ref={dialog} aria-labelledby="history-title"
    onCancel={onClose} onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <div className={styles.body}>
      <header>
        <h2 id="history-title"><Icon name="history" size={22}/>Scan history</h2>
        <button type="button" className={common.closeButton} aria-label="Close scan history" onClick={onClose}><Icon name="close"/></button>
      </header>
      <div className={styles.scope}>
        <label>Profile and regions
          <select value={sourceIndex} onChange={event => {
            setSourceIndex(Number(event.target.value));
            setChosen('');
            setLimit(30);
          }}>
            {sources.map(({ profile, regions, items }, i) => <option key={i} value={i}>
              {profile} · {regions.join(', ')} · {items.length} {items.length === 1 ? 'scan' : 'scans'}
            </option>)}
          </select>
        </label>
        <button type="button" className={common.secondaryBtn} onClick={exportHistory}>
          <Icon name="download"/>History CSV
        </button>
      </div>
      <div className={styles.content} key={sourceIndex}>
        <Trend items={items} selected={selected} onChange={id => {
          setChosen(id);
          table.current.scrollTop = 0;
        }}/>
        {incomplete && <p className={styles.notice}><i/>Striped bars indicate incomplete scans. Lower counts can reflect missing inventory.</p>}
        <div ref={table} className={styles.table} role="region" aria-label="Saved scan history" tabIndex={0}>
          <table>
            <thead><tr>
              <th scope="col">Captured</th><th scope="col">Resources</th><th scope="col">Connections</th><th scope="col">Warnings</th>
            </tr></thead>
            <tbody>
              {items.slice(0, limit).map(item => <tr key={item.id} data-current={selected.id === item.id}>
                <th scope="row">
                  <label>
                    <input type="radio" name="history-scan" checked={selected.id === item.id} onChange={() => setChosen(item.id)}/>
                    {formatSavedScanTime(item.capturedAt)}
                    {item.id === displayed?.id && <small>Viewing</small>}
                  </label>
                </th>
                <td>{number.format(item.nodes)}</td><td>{number.format(item.edges)}</td>
                <td>{item.warnings ? <span className={styles.warning}>{item.warnings}</span> : '0'}</td>
              </tr>)}
            </tbody>
          </table>
          {limit < items.length && <button type="button" className={common.quietBtn} onClick={() => setLimit(limit + 30)}>Show older scans</button>}
        </div>
      </div>
      <footer>
        <div role="status"><strong>{formatSavedScanTime(selected.capturedAt)}</strong>
          <small>{comparisonIssue || 'Compare this scan with the open topology.'}</small>
        </div>
        <button type="button" className={common.secondaryBtn} disabled={Boolean(comparisonIssue)} onClick={() => onCompare(selected)}>
          <Icon name="compare"/>Compare with canvas
        </button>
        <button type="button" className={common.primaryBtn} disabled={selected.id === displayed?.id} onClick={() => onOpen(selected)}>
          Open scan<Icon name="arrowRight"/>
        </button>
      </footer>
    </div>
  </dialog>;
}
