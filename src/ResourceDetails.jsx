import { useEffect, useMemo, useRef, useState } from 'react';
import { downloadBlob } from './download.mjs';
import Icon from './Icon.jsx';
import CapturedResourceProperties from './CapturedResourceProperties.jsx';
import { serviceSymbol } from './topologyCard.mjs';
import { resourceReport } from './resourceInventory.mjs';
import common from '../styles/Home.module.css';
import styles from './ResourceDetails.module.css';

function ResourceId({ id }) {
  const [notice, setNotice] = useState('');
  const field = useRef(null);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      setNotice('ID copied');
    } catch {
      if (!field.current) return;
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(field.current);
      selection.removeAllRanges();
      selection.addRange(range);
      setNotice('ID selected. Use Ctrl+C to copy.');
    }
  }
  return <div>
    <dt>Resource ID</dt>
    <dd className={styles.identifier}>
      <span ref={field}>{id}</span>
      <button type="button" className={common.quietBtn} onClick={copy} title="Copy resource ID" aria-label="Copy resource ID">
        <Icon name={notice === 'ID copied' ? 'check' : 'copy'} size={15}/>
      </button>
      {notice && <small role="status">{notice}</small>}
    </dd>
  </div>;
}

function Related({ visible, rows, node, onSelect, describe }) {
  const [limit, setLimit] = useState(12);
  const connections = useMemo(() => {
    const byId = new Map(rows.map(row => [row.graphId, row]));
    return visible.edges.flatMap(edge => {
      const { source, target, id } = edge.data;
      if (source !== node.id && target !== node.id) return [];
      const outgoing = source === node.id;
      const row = byId.get(outgoing ? target : source);
      return row ? [{ id, row, outgoing, label: describe(edge) }] : [];
    }).sort((a, b) => a.row.name.localeCompare(b.row.name) || a.id.localeCompare(b.id));
  }, [visible, rows, node, describe]);
  return <section className={styles.related} aria-label="Visible connections">
    <h3>Visible connections <small>{connections.length}</small></h3>
    {connections.slice(0, limit).map(({ id, row, outgoing, label }) =>
      <button className={styles.link} data-outgoing={outgoing} type="button" key={id} onClick={() => onSelect(row)}>
        <Icon name="arrowRight" size={16}/>
        <span><strong>{row.name}</strong><small>{outgoing ? 'To' : 'From'} · {label}</small>
          {row.id !== row.name && <small>{row.id}</small>}
        </span>
        <Icon name="chevronRight" size={16}/>
      </button>)}
    {!connections.length && <p>No connected resources in this view.</p>}
    {connections.length > limit && <button type="button" className={common.secondaryBtn} onClick={() => setLimit(limit + 12)}>
      Show more connections
    </button>}
  </section>;
}

export default function ResourceDetails({
  node, service, context, graph, visible, rows, hidden, pinned, inventory, history,
  onClose, onSelect, onReveal, onTogglePin, onFocus, onAnalyze, onHistory, describe
}) {
  function download() {
    const report = resourceReport(node, context, graph, describe);
    downloadBlob(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }), 'awsome-resource.json');
  }
  return <section className={styles.details} aria-label="Resource details">
    <header>
      <span>Resource details</span>
      {history.ids.length > 1 && <>
        <button type="button" className={common.quietBtn} aria-label="Previous resource" title="Previous resource"
          disabled={!history.index} onClick={() => onHistory(-1)}><Icon name="chevronRight"/></button>
        <button type="button" className={common.quietBtn} aria-label="Next resource" title="Next resource"
          disabled={history.index === history.ids.length - 1} onClick={() => onHistory(1)}><Icon name="chevronRight"/></button>
      </>}
      <button type="button" className={common.closeButton} onClick={onClose} aria-label="Close resource details">
        <Icon name="close" size={15}/>
      </button>
    </header>
    <div className={styles.title}>
      <img src={serviceSymbol(node.type, service.fallbackColor)} width={42} height={42} alt=""/>
      <div><h2>{node.label || node.resourceId}</h2><span>{service.heading}</span></div>
    </div>
    {hidden && <p className={common.filteredSelectionNote}>Hidden by the current filters</p>}
    <div className={styles.actions}>
      {(inventory || hidden) && <button type="button" className={common.primaryBtn} onClick={() => onReveal(node)}>
        <Icon name="network"/>{hidden ? 'Reveal and clear filters' : 'Show on canvas'}
      </button>}
      <button type="button" className={common.secondaryBtn} onClick={() => onTogglePin(node.id)} aria-pressed={pinned}>
        <Icon name="pin"/>{pinned ? 'Unpin' : 'Pin'}
      </button>
      <button type="button" className={common.secondaryBtn} onClick={() => onFocus(node, 1)}
        title="Replace filters with this resource and its direct connections"><Icon name="network"/>Focus connections</button>
      <button type="button" className={common.secondaryBtn} onClick={() => onAnalyze('path')}><Icon name="route"/>Trace a path</button>
      <button type="button" className={common.secondaryBtn} onClick={() => onAnalyze('compare')}><Icon name="compare"/>Compare</button>
    </div>
    <div className={styles.heading}>
      <h3>Properties</h3>
      <button type="button" className={common.quietBtn} title="Export this resource and its connections in the full scan"
        aria-label="Export resource JSON" onClick={download}><Icon name="download" size={14}/>JSON</button>
    </div>
    <dl className={styles.fields}>
      <ResourceId key={node.id} id={node.resourceId}/>
      <div><dt>Region</dt><dd>{node.region || context.region || 'Unknown'}</dd></div>
      <div><dt>Profile</dt><dd>{context.profile || 'Unknown'}</dd></div>
      <CapturedResourceProperties details={node.details}/>
    </dl>
    <Related key={node.id} visible={visible} rows={rows} node={node} onSelect={onSelect} describe={describe}/>
  </section>;
}
