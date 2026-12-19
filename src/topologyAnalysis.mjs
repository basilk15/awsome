import { splitLiveGraphId } from './liveRegions.mjs';
import { IMPORTED_FROM_LIVE } from './planning/liveTopology.mjs';
import { MAX_PLANNING_RESOURCE_ID_LENGTH } from './planningDocument.mjs';

const LEGACY_LIVE_ID_LENGTH = 320;
const TARGET_REGISTRATION_ID = /^(target_(?:ec2|ip|lambda|alb)-.+-(?:default|\d+))-\d+$/;

export function indexTopology(graph) {
  const neighbors = new Map(graph.nodes.map(({ data }) => [data.id, []]));
  for (const edge of graph.edges) {
    const { source, target } = edge.data;
    if (!neighbors.has(source) || !neighbors.has(target)) continue;
    neighbors.get(source).push({ id: target, edge, forward: true });
    neighbors.get(target).push({ id: source, edge, forward: false });
  }
  return neighbors;
}

function traverse(index, start, { directed, excluded, end } = {}) {
  const previous = new Map();
  if (!index.has(start) || start === excluded) return previous;
  const queue = [start];
  previous.set(start, null);
  for (let i = 0; i < queue.length; i++) {
    const from = queue[i];
    if (from === end) break;
    for (const step of index.get(from)) {
      if (step.id === excluded || previous.has(step.id) || (directed && !step.forward)) continue;
      previous.set(step.id, { ...step, from });
      queue.push(step.id);
    }
  }
  return previous;
}

export function tracePath(index, start, end, directed) {
  const previous = traverse(index, start, { end, directed });
  if (!previous.has(end)) return null;
  const steps = [];
  for (let id = end; id !== start;) {
    const step = previous.get(id);
    steps.push(step);
    id = step.from;
  }
  return steps.reverse();
}

export function simulateRemoval(index, anchor, excluded) {
  if (anchor === excluded || !index.has(excluded)) return null;
  const before = traverse(index, anchor);
  if (!before.has(excluded)) return null;
  const after = traverse(index, anchor, { excluded });
  return {
    detached: [...before.keys()].filter(id => id !== excluded && !after.has(id)),
    retained: after.size - 1
  };
}

const identity = (region, id) => JSON.stringify([region, id]);
const localId = id => splitLiveGraphId(id || '').localId;
const rowIdentity = row => identity(row.region, localId(row.graphId));
const nodeIdentity = node => identity(node.region, localId(node.liveNodeId));

function registrationIdentity(region, local) {
  // Native target registration IDs end in an enumeration index after the port.
  const match = TARGET_REGISTRATION_ID.exec(local);
  return match && identity(region, match[1]);
}

function legacyIdentity(node) {
  if (node.liveNodeId?.length === LEGACY_LIVE_ID_LENGTH) return identity(node.region, node.liveNodeId);
}

function indexCandidate(index, key, candidate) {
  const group = index.get(key);
  if (group) group.push(candidate);
  else index.set(key, [candidate]);
}

function matchUniqueCandidates(imported, candidatesFor, matchedNodes, matchedRows) {
  const claims = new Map();
  for (const node of imported) {
    if (matchedNodes.has(node)) continue;
    const candidates = candidatesFor(node);
    if (candidates?.length === 1 && !matchedRows.has(candidates[0])) {
      indexCandidate(claims, candidates[0], node);
    }
  }
  for (const [row, nodes] of claims) {
    if (nodes.length !== 1) continue;
    matchedRows.add(row);
    matchedNodes.add(nodes[0]);
  }
}

function classifyUnmatchedImports(nodes, { coverage = [], warnings = [] }) {
  if (!coverage.length) {
    return warnings.length ? { unseen: [], unverified: nodes } : { unseen: nodes, unverified: [] };
  }

  const coverageByRegion = new Map(coverage.map(entry => [entry.region, entry]));
  const unseen = [];
  const unverified = [];
  for (const node of nodes) {
    const regionCoverage = coverageByRegion.get(node.region);
    const unavailable = regionCoverage?.unavailableTypes ?? [];
    if (!regionCoverage || regionCoverage.failed || unavailable.includes('*')
      || unavailable.includes(node.liveResourceType) || (unavailable.length > 0 && !node.liveResourceType)) {
      unverified.push(node);
    } else {
      unseen.push(node);
    }
  }
  return { unseen, unverified };
}

export function reviewPlan(rows, plan, profile, regions, graph = {}) {
  const live = new Set(rows.map(rowIdentity));
  const imported = plan.nodes.filter(node => node.provenance === IMPORTED_FROM_LIVE
    && node.profile === profile && regions.includes(node.region));
  const represented = new Set(imported.map(nodeIdentity));
  const matchedRows = new Set(rows.filter(row => represented.has(rowIdentity(row))));
  const matchedNodes = new Set(imported.filter(node => live.has(nodeIdentity(node))));

  const registrations = new Map();
  const legacyPrefixes = new Map();
  for (const row of rows) {
    const local = localId(row.graphId);
    const key = registrationIdentity(row.region, local);
    if (key && !matchedRows.has(row)) indexCandidate(registrations, key, row);
    // Old plans clipped either unqualified or region-qualified IDs before saving.
    for (const id of [local, `${row.region}::${local}`]) {
      if (id.length > LEGACY_LIVE_ID_LENGTH) {
        indexCandidate(legacyPrefixes, identity(row.region, id.slice(0, LEGACY_LIVE_ID_LENGTH)), row);
      }
    }
  }
  matchUniqueCandidates(imported, node => {
    if (legacyPrefixes.has(legacyIdentity(node))) return;
    return registrations.get(registrationIdentity(node.region, localId(node.liveNodeId)));
  }, matchedNodes, matchedRows);
  matchUniqueCandidates(imported, node => {
    const candidates = legacyPrefixes.get(legacyIdentity(node));
    if (candidates?.length !== 1 || !node.resourceId) return candidates;
    const [row] = candidates;
    if (typeof row.id === 'string' && row.id.trim().slice(0, MAX_PLANNING_RESOURCE_ID_LENGTH) === node.resourceId) {
      return candidates;
    }
  }, matchedNodes, matchedRows);

  return {
    unplanned: rows.filter(row => !matchedRows.has(row)),
    ...classifyUnmatchedImports(imported.filter(node => !matchedNodes.has(node)), graph),
    local: plan.nodes.filter(node => !node.provenance)
  };
}

export function filterCoverageItems(items, query, resourceType) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return items;
  return items.filter(item => {
    const fields = [item.name, item.resourceId || item.id, item.graphId, item.liveNodeId,
      resourceType(item), item.region].filter(Boolean).join(' ').toLowerCase();
    return terms.every(term => fields.includes(term));
  });
}
