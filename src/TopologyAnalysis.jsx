import { useMemo, useState } from 'react';
import CapturedResourceProperties from './CapturedResourceProperties.jsx';
import { resourceInventoryRows } from './resourceInventory.mjs';
import { indexTopology, reviewPlan, simulateRemoval, tracePath } from './topologyAnalysis.mjs';
import { formatRemovalSimulation } from './topologyReport.mjs';
import { formatTopologyTrace, traceStepCaption } from './topologyTrace.mjs';
import styles from '../styles/Home.module.css';

const views = [
  ['path', 'Trace a path'],
  ['removal', 'Simulate removal'],
  ['plan', 'Review plan coverage']
];

function downloadText(report, filename) {
  const url = URL.createObjectURL(new Blob([report], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function resourceOptionLabels(rows) {
  const labels = new Map();
  const seen = new Set();
  const duplicates = new Set();
  for (const { graphId, name, id, region } of rows) {
    const label = [name, name !== id && id, region].filter(Boolean).join(' · ');
    if (seen.has(label)) duplicates.add(label);
    seen.add(label);
    labels.set(graphId, label);
  }
  for (const [graphId, label] of labels) {
    if (duplicates.has(label)) labels.set(graphId, `${label} · ${graphId}`);
  }
  return labels;
}

function ResourcePicker({ label, value, rows, selectedRow, optionLabels, onChange }) {
  const options = selectedRow && !rows.some(row => row.graphId === value) ? [selectedRow, ...rows] : rows;
  return <label className={styles.analysisField}>{label}
    <select value={value} onChange={event => onChange(event.target.value)}>
      <option value="">Choose a resource</option>
      {options.map(row => <option key={row.graphId} value={row.graphId}>
        {optionLabels.get(row.graphId)}
      </option>)}
    </select>
  </label>;
}

function ResultList({ title, items, description, showCount = true }) {
  const [limit, setLimit] = useState(25);
  return <details className={styles.analysisGroup}><summary>{title}{showCount && <> <strong>{items.length}</strong></>}</summary>
    {description && <p>{description}</p>}
    <ul>{items.slice(0, limit).map(item => <li key={item.graphId || item.id}>{item.name}
      <small>{[item.resourceId || item.id, item.region].filter(Boolean).join(' · ')}</small>
    </li>)}</ul>
    {items.length > limit && <button className={styles.secondaryBtn} onClick={() => setLimit(limit + 25)}>Show more</button>}
  </details>;
}

function PathStep({ resource, details, caption }) {
  return <li><details>
    <summary>{resource.name}{caption && <small>{caption}</small>}</summary>
    <dl className={`${styles.detailsList} ${styles.pathStepDetails}`}>
      <div><dt>Resource ID</dt><dd>{resource.id}</dd></div>
      <div><dt>Resource type</dt><dd>{resource.type}</dd></div>
      {resource.region && <div><dt>Region</dt><dd>{resource.region}</dd></div>}
      <CapturedResourceProperties details={details} showEmpty/>
    </dl>
  </details></li>;
}

export default function TopologyAnalysis({ graph, context, regions, services, plan, initialId, onPlan, planDisabled, edgeLabel }) {
  const [view, setView] = useState('path');
  const [start, setStart] = useState(initialId || '');
  const [end, setEnd] = useState('');
  const [directed, setDirected] = useState(false);
  const [filter, setFilter] = useState('');
  const rows = useMemo(() => resourceInventoryRows(graph.nodes, context, services)
    .sort((a, b) => a.name.localeCompare(b.name)), [graph, context, services]);
  const byId = useMemo(() => new Map(rows.map(row => [row.graphId, row])), [rows]);
  const nodeById = useMemo(() => new Map(graph.nodes.map(({ data }) => [data.id, data])), [graph]);
  const optionLabels = useMemo(() => resourceOptionLabels(rows), [rows]);
  const query = filter.trim().toLowerCase();
  const matchingRows = useMemo(() => query ? rows.filter(({ name, id, type, region }) =>
    [name, id, type, region].some(value => String(value ?? '').toLowerCase().includes(query))) : rows, [rows, query]);
  const index = useMemo(() => indexTopology(graph), [graph]);
  const ready = start && end && start !== end;
  const path = useMemo(() => ready && view === 'path' ? tracePath(index, start, end, directed) : null,
    [index, start, end, directed, ready, view]);
  const removal = useMemo(() => ready && view === 'removal' ? simulateRemoval(index, start, end) : null,
    [index, start, end, ready, view]);
  const coverage = useMemo(() => view === 'plan' ? reviewPlan(rows, plan, context.profile, regions, graph) : null,
    [view, rows, plan, context, regions, graph]);
  const incompleteInventory = graph.warnings?.length > 0;
  function openPath() {
    const ids = new Set([start, ...path.map(step => step.id)]);
    onPlan('path', { nodes: graph.nodes.filter(({ data }) => ids.has(data.id)), edges: path.map(step => step.edge) });
  }
  function downloadTrace() {
    const report = formatTopologyTrace({ context, regions, directed, start, path, byId, edgeLabel, incompleteInventory });
    downloadText(report, 'awsome-topology-trace.txt');
  }
  function downloadSimulation() {
    const report = formatRemovalSimulation({ context, regions, anchor: start, removed: end, removal, byId, incompleteInventory });
    downloadText(report, 'awsome-removal-simulation.txt');
  }
  return <section className={styles.analysis} aria-label="Topology analysis">
    <header><h2>Topology analysis</h2></header>
    <nav aria-label="Analysis tools">{views.map(([key, title]) => <button key={key} type="button"
      aria-pressed={view === key} onClick={() => setView(key)}>{title}</button>)}</nav>
    {view !== 'plan' ? <>
      <p>{view === 'path' ? 'Find the shortest chain of recorded relationships between two resources.' :
        'Follows recorded relationships in either direction. Traffic, reachability, and outages are outside the simulation’s scope.'}</p>
      <label className={`${styles.analysisField} ${styles.analysisFilter}`}>Filter resources
        <input type="search" value={filter} onChange={event => setFilter(event.target.value)} autoComplete="off"/>
      </label>
      <div role="status">{query && !matchingRows.length && <p>No resources match the filter.</p>}</div>
      <div className={styles.analysisPickers}>
        <ResourcePicker label={view === 'path' ? 'Starting resource' : 'Anchor resource'} rows={matchingRows}
          value={start} selectedRow={byId.get(start)} optionLabels={optionLabels} onChange={setStart}/>
        <ResourcePicker label={view === 'path' ? 'Destination' : 'Resource to remove'} rows={matchingRows}
          value={end} selectedRow={byId.get(end)} optionLabels={optionLabels} onChange={setEnd}/>
      </div>
      {view === 'path' && <label><input type="checkbox" checked={directed} onChange={event => setDirected(event.target.checked)}/> Follow edge direction only</label>}
      {start && start === end && <p role="status">Choose two different resources.</p>}
      {ready && view === 'path' && (path ? <>
        <h3>{path.length} relationship{path.length === 1 ? '' : 's'} on this path</h3>
        <ol className={styles.pathSteps}>
          <PathStep key={start} resource={byId.get(start)} details={nodeById.get(start).details}/>
          {path.map(step => <PathStep key={step.id} resource={byId.get(step.id)} details={nodeById.get(step.id).details}
            caption={traceStepCaption(step, edgeLabel)}/>)}
        </ol>
        <div className={styles.actionsGroup}>
          <button type="button" className={styles.secondaryBtn} disabled={planDisabled} onClick={openPath}>Open path in planner</button>
          <button type="button" className={styles.secondaryBtn} onClick={downloadTrace}>Download trace</button>
        </div>
      </> : <p role="status">No matching path in this scan.</p>)}
      {ready && view === 'removal' && (removal ? <>
        <h3>{removal.detached.length} disconnected · {removal.retained} still connected</h3>
        {removal.detached.length + removal.retained > 0 && <meter aria-label="Share of remaining resources disconnected" min={0}
          max={removal.detached.length + removal.retained} value={removal.detached.length}/>}
        <div className={styles.actionsGroup}>
          <button type="button" className={styles.secondaryBtn} onClick={downloadSimulation}>Download simulation</button>
        </div>
        {removal.detached.length > 0 && <ResultList title="View disconnected resources" showCount={false}
          items={removal.detached.map(id => byId.get(id))}/>}
      </> : <p role="status">The selected resources were already disconnected in this scan.</p>)}
    </> : <>
      <h3>{plan.name}</h3><p>{rows.length - coverage.unplanned.length} of {rows.length} scanned resources are linked to this plan. Matches use imported resource identity, profile, and region.</p>
      {rows.length > 0 && <meter aria-label="Scanned resources represented in plan" min={0} max={rows.length} value={rows.length - coverage.unplanned.length}/>}
      <ResultList title="Scanned resources outside the plan" items={coverage.unplanned}/>
      <ResultList title="Imported resources unseen in this scan" items={coverage.unseen}/>
      {coverage.unverified.length > 0 && <ResultList title="Could not verify"
        description="This scan did not capture enough inventory to tell whether these imported resources are still present."
        items={coverage.unverified.map(node => ({ ...node, resourceId: node.resourceId || node.liveNodeId }))}/>}
      <ResultList title="Locally designed services" items={coverage.local}/>
      {coverage.unplanned.length > 0 && <button type="button" className={styles.secondaryBtn} disabled={planDisabled} onClick={() => onPlan('full')}>Open scan in planner</button>}
    </>}
  </section>;
}
