import { downloadBlob } from './download.mjs';
import ResourceComparison from './ResourceComparison.jsx';
import ConnectionGroups from './ConnectionGroups.jsx';
import RemovalRanking from './RemovalRanking.jsx';
import Icon from './Icon.jsx';
import { useMemo, useRef, useState } from 'react';
import CapturedResourceProperties from './CapturedResourceProperties.jsx';
import { resourceInventoryRows } from './resourceInventory.mjs';
import { coverageGroups, filterCoverageItems, indexTopology, reviewPlan, simulateRemoval, tracePath } from './topologyAnalysis.mjs';
import { formatPlanCoverage, formatRemovalRanking, formatRemovalSimulation } from './topologyReport.mjs';
import { isIpTargetRegistration } from './targetRegistration.mjs';
import { formatTopologyTrace, traceStepCaption } from './topologyTrace.mjs';
import styles from '../styles/Home.module.css';

const views = [
  ['path', 'Trace a path', 'route'],
  ['compare', 'Compare resources', 'compare'],
  ['groups', 'Connection groups', 'network'],
  ['removal', 'Simulate removal', 'layers'],
  ['plan', 'Review plan coverage', 'chart']
];

function downloadText(report, filename) {
  downloadBlob(new Blob([report], { type: 'text/plain;charset=utf-8' }), filename);
}

function resourceCaptions(rows) {
  const captions = new Map();
  const graphIdsByLabel = new Map();
  for (const { graphId, name, id, region, targetAvailabilityZone } of rows) {
    const caption = [name !== id && id, region, targetAvailabilityZone].filter(Boolean).join(' · ');
    const label = [name, caption].filter(Boolean).join(' · ');
    const graphIds = graphIdsByLabel.get(label) ?? [];
    graphIds.push(graphId);
    graphIdsByLabel.set(label, graphIds);
    captions.set(graphId, caption);
  }
  for (const graphIds of graphIdsByLabel.values()) {
    if (graphIds.length < 2) continue;
    for (const graphId of graphIds) {
      captions.set(graphId, [captions.get(graphId), graphId].filter(Boolean).join(' · '));
    }
  }
  return captions;
}

function ResourcePicker({ label, value, rows, selectedRow, captions, onChange }) {
  const options = selectedRow && !rows.some(row => row.graphId === value) ? [selectedRow, ...rows] : rows;
  return <label className={styles.analysisField}>{label}
    <select value={value} onChange={event => onChange(event.target.value)}>
      <option value="">Choose a resource</option>
      {options.map(row => <option key={row.graphId} value={row.graphId}>
        {[row.name, captions.get(row.graphId)].filter(Boolean).join(' · ')}
      </option>)}
    </select>
  </label>;
}

function ResultList({ title, items, description, showCount = true, renderItem, totalCount, initiallyOpen }) {
  const [limit, setLimit] = useState(25);
  return <details className={styles.analysisGroup} open={initiallyOpen}><summary>{title}{showCount && <> <strong>{items.length}{totalCount !== undefined && ` of ${totalCount}`}</strong></>}</summary>
    {description && <p>{description}</p>}
    {totalCount !== undefined && !items.length ? <p>No matching resources.</p> : <ul>
      {items.slice(0, limit).map(item => <li key={item.graphId || item.id}>{renderItem(item)}</li>)}
    </ul>}
    {items.length > limit && <button className={styles.secondaryBtn} onClick={() => setLimit(limit + 25)}>Show more</button>}
  </details>;
}

function ResourceDisclosure({ resource, details, caption, name = resource.name }) {
  return <details>
    <summary>{name}{caption && <small>{caption}</small>}</summary>
    <dl className={`${styles.detailsList} ${styles.analysisResourceDetails}`}>
      <div><dt>Resource ID</dt><dd>{resource.id}</dd></div>
      <div><dt>Resource type</dt><dd>{resource.type}</dd></div>
      {resource.region && <div><dt>Region</dt><dd>{resource.region}</dd></div>}
      <CapturedResourceProperties details={details} showEmpty/>
    </dl>
  </details>;
}

function TraceResult({ path, originalPath, exclusions, onChange, start, byId, nodeById, captions, edgeLabel, incomplete, children }) {
  const heading = useRef(null);
  const nameCounts = useMemo(() => {
    const counts = new Map();
    for (const { name } of byId.values()) counts.set(name, (counts.get(name) || 0) + 1);
    return counts;
  }, [byId]);
  function label(id) {
    const { name } = byId.get(id);
    return nameCounts.get(name) > 1 ? [name, captions.get(id)].filter(Boolean).join(' · ') : name;
  }
  function changeExclusions(next) {
    onChange(next);
    // The activated step or exclusion usually disappears when the trace changes.
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: 'center' });
    });
  }
  return <div className={styles.traceResult}>
    {exclusions.length > 0 && <div className={styles.traceExclusions} role="group" aria-label="Excluded from trace">
      <strong>Excluded from trace</strong>
      {exclusions.map(id => <button type="button" key={id} aria-label={`Include ${label(id)} again`}
        onClick={() => changeExclusions(exclusions.filter(item => item !== id))}>
        <span>{label(id)}</span><Icon name="close" size={14}/>
      </button>)}
      {exclusions.length > 1 && <button type="button" className={styles.traceReset} onClick={() => changeExclusions([])}>
        Clear exclusions
      </button>}
    </div>}
    <h3 ref={heading} tabIndex={-1} aria-live="polite" aria-atomic="true">
      {path ? <>
        {path.length} relationship{path.length === 1 ? '' : 's'} on this path
        {exclusions.length > 0 && <span>{path.length === originalPath.length ? 'Same length as the original path'
          : `${path.length - originalPath.length} more than the original path`}</span>}
      </> : originalPath ? 'No path found with these exclusions.' : 'No matching path in this scan.'}
    </h3>
    {incomplete && <p>Missing connections can change these results.</p>}
    {path && <>
      <ol className={styles.pathSteps}>
        <li key={start}><ResourceDisclosure name={label(start)} resource={byId.get(start)} details={nodeById.get(start).details}/></li>
        {path.map((step, i) => <li key={step.id}>
          <ResourceDisclosure name={label(step.id)} resource={byId.get(step.id)} details={nodeById.get(step.id).details}
            caption={traceStepCaption(step, edgeLabel)}/>
          {i < path.length - 1 && <button type="button" className={styles.traceExclude}
            aria-label={`Exclude ${label(step.id)} from trace`} onClick={() => changeExclusions([...exclusions, step.id])}>
            <Icon name="minus" size={14}/>Exclude
          </button>}
        </li>)}
      </ol>
      {children}
    </>}
  </div>;
}

function coverageZone(item) {
  if (!isIpTargetRegistration(item.graphId || item.liveNodeId) && item.liveResourceType !== 'target_ip') return '';
  return item.targetAvailabilityZone === undefined ? 'Zone not saved' : item.targetAvailabilityZone || 'Zone not reported';
}

function CoverageResults({ coverage, filter, setFilter, resourceType }) {
  const query = filter.trim().toLowerCase().replace(/\s+/g, ' ');
  const groups = coverageGroups(coverage).filter(group => group.items.length || group.key !== 'unverified');
  const results = groups.map(group => ({
    ...group,
    matches: filterCoverageItems(group.items, query, resourceType),
    captions: resourceCaptions(group.items.map(item => ({
      graphId: item.graphId || item.id,
      name: item.name,
      id: item.graphId ? item.id : item.resourceId || item.liveNodeId || item.id,
      region: item.region,
      targetAvailabilityZone: coverageZone(item)
    })))
  }));
  const matchCount = results.reduce((count, group) => count + group.matches.length, 0);
  return <>
    <label className={`${styles.analysisField} ${styles.analysisFilter}`}>Search coverage results
      <input type="search" placeholder="Name, type, region or ID" value={filter} onChange={event => setFilter(event.target.value)} autoComplete="off"/>
    </label>
    <div role="status">{query && (matchCount ? <span className={styles.analysisSearchStatus}>
      {matchCount} matching coverage result{matchCount === 1 ? '' : 's'}.
    </span> : <p>No coverage results match your search.</p>)}</div>
    {results.map(({ key, title, items, matches, description, captions }) => <ResultList key={JSON.stringify([key, query])}
      title={title} description={description} items={matches} totalCount={query ? items.length : undefined}
      initiallyOpen={query ? matches.length > 0 : undefined} renderItem={item => <>
        {item.name}<small>{[captions.get(item.graphId || item.id), resourceType(item)].filter(Boolean).join(' · ')}</small>
      </>}/>)}
  </>;
}

export default function TopologyAnalysis({ graph, context, regions, services, planningServices, plan, selection, setSelection, onShow, onInspect, onPlan, planDisabled, edgeLabel }) {
  const { view = 'path', start = '', end = '', directed = false, exclusions = [] } = selection || {};
  const update = patch => setSelection(current => ({ ...current, ...patch }));
  const [filter, setFilter] = useState('');
  const [coverageFilter, setCoverageFilter] = useState('');
  const simulationHeading = useRef(null);
  const rows = useMemo(() => resourceInventoryRows(graph.nodes, context, services)
    .sort((a, b) => a.name.localeCompare(b.name)), [graph, context, services]);
  const byId = useMemo(() => new Map(rows.map(row => [row.graphId, row])), [rows]);
  const nodeById = useMemo(() => new Map(graph.nodes.map(({ data }) => [data.id, data])), [graph]);
  const pickerCaptions = useMemo(() => resourceCaptions(rows), [rows]);
  const query = filter.trim().toLowerCase();
  const matchingRows = useMemo(() => query ? rows.filter(({ name, id, type, region, targetAvailabilityZone }) =>
    [name, id, type, region, targetAvailabilityZone].some(value => String(value ?? '').toLowerCase().includes(query))) : rows, [rows, query]);
  const index = useMemo(() => indexTopology(graph), [graph]);
  const ready = byId.has(start) && byId.has(end) && start !== end;
  const originalPath = useMemo(() => ready && view === 'path' ? tracePath(index, start, end, directed) : null,
    [index, start, end, directed, ready, view]);
  const path = useMemo(() => originalPath && exclusions.length ? tracePath(index, start, end, directed, exclusions) : originalPath,
    [originalPath, index, start, end, directed, exclusions]);
  const removal = useMemo(() => ready && view === 'removal' ? simulateRemoval(index, start, end) : null,
    [index, start, end, ready, view]);
  const disconnected = useMemo(() => {
    const items = removal?.detached.map(id => byId.get(id)) ?? [];
    return { items, captions: resourceCaptions(items) };
  }, [removal, byId]);
  const coverage = useMemo(() => view === 'plan' ? reviewPlan(rows, plan, context.profile, regions, graph) : null,
    [view, rows, plan, context, regions, graph]);
  const incompleteCoverage = graph.warnings?.length > 0
    || graph.coverage?.some(entry => entry.failed || entry.unavailableTypes?.length || entry.incompleteEdges);
  const resourceType = item => item.type || services[item.liveResourceType]?.heading
    || planningServices.get(item.serviceKey)?.name || item.liveResourceType || item.serviceKey;
  function showPath() {
    onShow(exclusions.length ? 'Path with exclusions' : 'Traced path', [start, ...path.map(step => step.id)], path.map(step => step.edge));
  }
  function openPath() {
    const ids = new Set([start, ...path.map(step => step.id)]);
    onPlan('path', { nodes: graph.nodes.filter(({ data }) => ids.has(data.id)), edges: path.map(step => step.edge) });
  }
  function downloadTrace() {
    const report = formatTopologyTrace({ context, regions, directed, start, path, byId, edgeLabel, exclusions, incompleteInventory: incompleteCoverage });
    downloadText(report, 'awsome-topology-trace.txt');
  }
  function downloadSimulation() {
    const report = formatRemovalSimulation({ context, regions, anchor: start, removed: end, removal, byId, incompleteInventory: incompleteCoverage });
    downloadText(report, 'awsome-removal-simulation.txt');
  }
  function downloadRanking(ranking) {
    const report = formatRemovalRanking({ context, regions, anchor: start, ranking, byId, incompleteInventory: incompleteCoverage });
    downloadText(report, 'awsome-removal-ranking.txt');
  }
  function selectRemoval(id) {
    update({ end: id, exclusions: [] });
    requestAnimationFrame(() => {
      simulationHeading.current?.focus({ preventScroll: true });
      simulationHeading.current?.scrollIntoView({ block: 'center' });
    });
  }
  function downloadCoverage() {
    const report = formatPlanCoverage({ context, regions, plan, rows, coverage, resourceType, incompleteInventory: incompleteCoverage });
    downloadText(report, 'awsome-plan-coverage.txt');
  }
  return <section className={styles.analysis} aria-label="Topology analysis">
    <nav aria-label="Analysis tools">
      <h2>Analysis tools</h2>
      {views.map(([key, title, icon]) => <button key={key} type="button"
        aria-pressed={view === key} onClick={() => update({ view: key })}><Icon name={icon} size={18}/>{title}</button>)}
    </nav>
    <div className={styles.analysisBody} key={view}>
      <header><h2>{views.find(item => item[0] === view)[1]}</h2></header>
      {view === 'groups' ? <ConnectionGroups index={index} byId={byId} onShow={onShow}/> : view !== 'plan' ? <>
      <p>{view === 'path' ? 'Find the shortest chain of recorded relationships in the full scan. This does not test network reachability.' :
        view === 'compare' ? 'Compare two resources from the same scan, including properties that appear on only one of them.' :
        'Choose an anchor to see how many resources each removal would disconnect from it. The simulation follows recorded relationships in both directions. It cannot verify reachability, traffic, or outages.'}</p>
      <label className={`${styles.analysisField} ${styles.analysisFilter}`}>{view === 'removal' ? 'Filter resource choices' : 'Filter resources'}
        <input type="search" placeholder="Name, type, region or ID" value={filter} onChange={event => setFilter(event.target.value)} autoComplete="off"/>
      </label>
      <div role="status">{query && !matchingRows.length && <p>No resources match the filter.</p>}</div>
      <div className={styles.analysisPickers}>
        <ResourcePicker label={view === 'path' ? 'Starting resource' : view === 'compare' ? 'First resource' : 'Anchor resource'} rows={matchingRows}
          value={start} selectedRow={byId.get(start)} captions={pickerCaptions} onChange={start => update({ start, exclusions: [] })}/>
        <button type="button" className={styles.secondaryBtn} title="Swap resources" aria-label="Swap resources"
          disabled={!start && !end} onClick={() => update({ start: end, end: start })}><Icon name="compare"/></button>
        <ResourcePicker label={view === 'path' ? 'Destination' : view === 'compare' ? 'Second resource' : 'Resource to remove'} rows={matchingRows}
          value={end} selectedRow={byId.get(end)} captions={pickerCaptions} onChange={end => update({ end, exclusions: [] })}/>
      </div>
      {view === 'path' && <label><input type="checkbox" checked={directed} onChange={event => update({ directed: event.target.checked })}/> Follow edge direction only</label>}
      {start && start === end && <p role="status">Choose two different resources.</p>}
      {ready && view === 'compare' && <ResourceComparison left={byId.get(start)} right={byId.get(end)}
        nodeById={nodeById} index={index} context={context} onShow={onShow} onInspect={onInspect}/>}
      {ready && view === 'path' && <TraceResult path={path} originalPath={originalPath} start={start}
        exclusions={exclusions} onChange={exclusions => update({ exclusions })} incomplete={incompleteCoverage}
        byId={byId} nodeById={nodeById} captions={pickerCaptions} edgeLabel={edgeLabel}>
        <div className={styles.actionsGroup}>
          <button type="button" className={styles.primaryBtn} onClick={showPath}>
            <Icon name="route"/>Show path on canvas
          </button>
          <button type="button" className={styles.secondaryBtn} disabled={planDisabled} onClick={openPath}>Open path in planner</button>
          <button type="button" className={styles.secondaryBtn} onClick={downloadTrace}>Download trace</button>
        </div>
      </TraceResult>}
      {ready && view === 'removal' && (removal ? <section className={styles.simulationResult}>
        <h3 ref={simulationHeading} tabIndex={-1}>{removal.detached.length} disconnected · {removal.retained} still connected</h3>
        {removal.detached.length + removal.retained > 0 && <meter aria-label="Share of remaining resources disconnected" min={0}
          max={removal.detached.length + removal.retained} value={removal.detached.length}/>}
        <div className={styles.actionsGroup}>
          {!!removal.detached.length && <button type="button" className={styles.primaryBtn}
            onClick={() => onShow('Disconnected by simulation', removal.detached)}><Icon name="network"/>Show disconnected resources</button>}
          <button type="button" className={styles.secondaryBtn} onClick={downloadSimulation}>Download simulation</button>
        </div>
        {removal.detached.length > 0 && <ResultList title="View disconnected resources" showCount={false}
          items={disconnected.items}
          renderItem={resource => <ResourceDisclosure resource={resource} details={nodeById.get(resource.graphId).details}
            caption={disconnected.captions.get(resource.graphId)}/>}/>}
      </section> : <p role="status">The selected resources were already disconnected in this scan.</p>)}
      {view === 'removal' && byId.has(start) && <RemovalRanking key={start} index={index} anchor={start} selected={end}
        byId={byId} captions={pickerCaptions} incompleteInventory={incompleteCoverage}
        onSelect={selectRemoval} onDownload={downloadRanking}/>}
    </> : <>
      <div className={styles.coverageHeading}><h3>{plan.name}</h3>
        <button type="button" className={styles.secondaryBtn} onClick={downloadCoverage}>Download full coverage</button>
      </div>
      <p>{rows.length - coverage.unplanned.length} of {rows.length} scanned resources have confirmed links to this plan.</p>
      {rows.length > 0 && <meter aria-label="Scanned resources represented in plan" min={0} max={rows.length} value={rows.length - coverage.unplanned.length}/>}
      <CoverageResults coverage={coverage} filter={coverageFilter} setFilter={setCoverageFilter}
        resourceType={resourceType}/>
      {coverage.unplanned.length > 0 && <button type="button" className={styles.secondaryBtn} disabled={planDisabled} onClick={() => onPlan('full')}>Open full scan in planner</button>}
    </>}
    </div>
  </section>;
}
