import { graphRegions, sameScanSource, splitLiveGraphId } from './liveRegions.mjs';
import { targetRegistrationBase } from './targetRegistration.mjs';

export function formatSavedScanTime(capturedAt) {
  return new Date(Number(capturedAt)).toLocaleString();
}

export function savedScanPickerResults({ snapshots, query, selectedId }) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = terms.length ? snapshots.filter(({ profile, region, capturedAt }) => {
    const metadata = `${profile} ${region} ${formatSavedScanTime(capturedAt)}`.toLowerCase();
    return terms.every((term) => metadata.includes(term));
  }) : snapshots;
  return { matches, selected: matches.find((item) => item.id === selectedId) };
}

export function updateSavedScanList(picker, snapshots, preferredId = picker.selectedId) {
  const searching = Boolean(picker.query.trim());
  const candidateId = searching ? picker.selectedId : preferredId;
  const selectedId = snapshots.some((item) => item.id === candidateId)
    ? candidateId
    : (searching ? '' : snapshots[0]?.id ?? '');
  return { ...picker, snapshots, selectedId };
}

export function savedScanComparisonIssue(selected, displayed) {
  if (!selected) return '';
  if (!displayed) return 'Open or scan a topology first.';
  if (selected.id === displayed.id) return 'You’re already viewing this scan. Choose another to compare.';
  if (!sameScanSource(
    selected.profile, graphRegions(selected.graph, selected.region),
    displayed.profile, graphRegions(displayed.graph, displayed.region)
  )) return 'Choose a scan with the same AWS profile and regions.';
  return '';
}

export function buildSnapshotComparison(selected, displayed) {
  const [earlier, later] = Number(selected.capturedAt) <= Number(displayed.capturedAt)
    ? [selected, displayed]
    : [displayed, selected];
  return { earlier, later, diff: compareTopologySnapshots(earlier.graph, later.graph) };
}

function byId(items) {
  return new Map((Array.isArray(items) ? items : [])
    .filter((item) => typeof item?.data?.id === 'string' && item.data.id)
    .map((item) => [item.data.id, item.data]));
}

function registrationKeys(nodes) {
  const byKey = new Map();
  const ambiguous = new Set();
  for (const [id, data] of nodes) {
    const { region } = splitLiveGraphId(id);
    const registration = targetRegistrationBase(id);
    if (!registration) continue;
    const key = JSON.stringify(['target', region, registration, data.details?.['Availability Zone'] ?? '']);
    if (byKey.has(key)) ambiguous.add(key);
    else byKey.set(key, id);
  }
  return new Map([...byKey].filter(([key]) => !ambiguous.has(key)).map(([key, id]) => [id, key]));
}

function indexGraph(graph) {
  const nodes = byId(graph?.nodes);
  const registrations = registrationKeys(nodes);
  const index = (items, identity) => new Map([...items].map(([id, data]) => {
    const fields = identity(data) ?? data;
    return [JSON.stringify(['id', fields.id]), { data, fields }];
  }));
  return {
    nodes: index(nodes, data => {
      const key = registrations.get(data.id);
      return key ? { ...data, id: key } : null;
    }),
    edges: index(byId(graph?.edges), data => {
      const { localId } = splitLiveGraphId(data.id);
      if (localId.startsWith('edge-target-group-target-')) {
        const target = registrations.get(data.target);
        if (target) return { ...data, id: JSON.stringify(['registration', data.source, target]), target };
      } else if (/^edge-route-rtb-[a-z0-9]+-\d+-/.test(localId) && typeof data.label === 'string') {
        if (data.label !== 'routes unspecified destination to target') {
          return { ...data, id: JSON.stringify(['vpc-route', data.source, data.label]) };
        }
      } else if (/^edge-transit-gateway-route-tgw-rtb-[a-z0-9]+-\d+-\d+-/.test(localId)) {
        return { ...data, id: JSON.stringify(['transit-route', data.source, data.target, data.label]) };
      }
      return null;
    })
  };
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key])]));
  }
  return value;
}

const fieldLabels = new Map([
  ['id', 'ID'], ['label', 'Name'], ['source', 'From'], ['target', 'To'],
  ['region', 'Region'], ['type', 'Resource type'], ['resourceId', 'Resource ID'], ['details', 'Details']
]);

function snapshotFields(item) {
  const fields = new Map();
  for (const [key, value] of Object.entries(item || {})) {
    if (key === 'details' && value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length) {
      for (const [name, detail] of Object.entries(value)) fields.set(`details.${name}`, { label: name, value: detail });
    } else {
      fields.set(`item.${key}`, { label: fieldLabels.get(key) || key, value });
    }
  }
  return fields;
}

export function compareFields(before, after) {
  const oldFields = snapshotFields(before);
  const newFields = snapshotFields(after);
  const keys = [...new Set([...oldFields.keys(), ...newFields.keys()])].sort((a, b) =>
    Number(a.startsWith('details.')) - Number(b.startsWith('details.')) || a.localeCompare(b));
  return keys.map((key) => {
    const oldField = oldFields.get(key);
    const newField = newFields.get(key);
    const different = JSON.stringify(stableValue(oldField?.value)) !== JSON.stringify(stableValue(newField?.value));
    return { key, label: (newField || oldField).label, before: oldField?.value, after: newField?.value, different };
  });
}

export function snapshotChangeFields(before, after) {
  return compareFields(before, after).filter(field => field.different)
    .map(({ key, label, before, after }) => ({ key, label, before, after }));
}

function regionOf(data, graph) {
  if (typeof data?.region === 'string' && data.region) return data.region;
  const id = data?.id || data?.source || '';
  const divider = id.indexOf('::');
  if (divider > 0) return id.slice(0, divider);
  return graph?.regions?.length === 1 ? graph.regions[0] : '';
}

function typeOf(data) {
  if (typeof data?.type === 'string' && data.type) return data.type;
  const rawId = String(data?.id || '').split('::').at(-1);
  return rawId.split('-')[0];
}

function coverageFor(graph, region) {
  const coverage = Array.isArray(graph?.coverage) ? graph.coverage : [];
  if (!coverage.length) return Array.isArray(graph?.warnings) && graph.warnings.length ? { failed: true } : null;
  return coverage.find((item) => item.region === region)
    || (coverage.length === 1 ? coverage[0] : { failed: true });
}

function comparable(graph, region, type, edge) {
  const coverage = coverageFor(graph, region);
  if (!coverage) return true;
  if (coverage.failed || (edge && coverage.incompleteEdges)) return false;
  const unavailable = coverage.unavailableTypes || [];
  return !unavailable.includes('*') && !unavailable.includes(type) && !(unavailable.length && !type);
}

function itemRegions(data, graph, kind) {
  if (kind !== 'edges') return [regionOf(data, graph)];
  const endpoints = [data.source, data.target].filter((id) => typeof id === 'string' && id);
  return [...new Set((endpoints.length ? endpoints : [data.id])
    .map((id) => regionOf({ id }, graph)))];
}

function compareItems(previousGraph, currentGraph, before, after, kind) {
  const added = [];
  const removed = [];
  const changed = [];
  const uncertain = [];
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const oldItem = before.get(id);
    const newItem = after.get(id);
    const oldData = oldItem?.data;
    const newData = newItem?.data;
    const data = newData || oldData;
    const regions = [
      ...(oldData ? itemRegions(oldData, previousGraph, kind) : []),
      ...(newData ? itemRegions(newData, currentGraph, kind) : [])
    ];
    const type = kind === 'edges' ? '' : typeOf(data);
    const edge = kind === 'edges';
    if (regions.some((region) => !comparable(previousGraph, region, type, edge) || !comparable(currentGraph, region, type, edge))) {
      uncertain.push(data);
    } else if (!oldData) added.push(newData);
    else if (!newData) removed.push(oldData);
    else if (JSON.stringify(stableValue(oldItem.fields)) !== JSON.stringify(stableValue(newItem.fields))) {
      changed.push({ before: oldData, after: newData });
    }
  }
  return { added, removed, changed, uncertain };
}

export function compareTopologySnapshots(previous, current) {
  const before = indexGraph(previous);
  const after = indexGraph(current);
  return {
    nodes: compareItems(previous, current, before.nodes, after.nodes, 'nodes'),
    edges: compareItems(previous, current, before.edges, after.edges, 'edges')
  };
}

export function snapshotChangeCount(diff) {
  return ['nodes', 'edges'].reduce((total, kind) =>
    total + diff[kind].added.length + diff[kind].removed.length + diff[kind].changed.length, 0);
}

export function snapshotUncertainCount(diff) {
  return diff.nodes.uncertain.length + diff.edges.uncertain.length;
}
