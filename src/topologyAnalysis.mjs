import { splitLiveGraphId } from './liveRegions.mjs';
import { IMPORTED_FROM_LIVE } from './planning/liveTopology.mjs';
import { MAX_PLANNING_RESOURCE_ID_LENGTH } from './planningDocument.mjs';
import { isIpTargetRegistration, targetRegistrationBase, targetRegistrationIdentity } from './targetRegistration.mjs';

const LEGACY_LIVE_ID_LENGTH = 320;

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

function traverse(index, start, { directed, excluded, end, maxDepth = Infinity } = {}) {
  const previous = new Map();
  if (!index.has(start) || excluded?.has(start)) return previous;
  const queue = [start];
  previous.set(start, null);
  let depth = 0;
  let nextLevel = 1;
  for (let i = 0; i < queue.length; i++) {
    if (i === nextLevel) {
      depth++;
      nextLevel = queue.length;
    }
    if (depth >= maxDepth) break;
    const from = queue[i];
    if (from === end) break;
    for (const step of index.get(from)) {
      if (excluded?.has(step.id) || previous.has(step.id) || (directed && !step.forward)) continue;
      previous.set(step.id, { ...step, from });
      queue.push(step.id);
    }
  }
  return previous;
}

// Include the anchor and follow recorded relationships in either direction.
export function neighborhoodIds(graph, anchor, hops) {
  return new Set(traverse(indexTopology(graph), anchor, { maxDepth: hops }).keys());
}

export function tracePath(index, start, end, directed, exclusions) {
  const previous = traverse(index, start, { end, directed, excluded: exclusions && new Set(exclusions) });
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
  const after = traverse(index, anchor, { excluded: new Set([excluded]) });
  return {
    detached: [...before.keys()].filter(id => id !== excluded && !after.has(id)),
    retained: after.size - 1
  };
}

// Count all single-resource cuts in one depth-first walk from the anchor.
// An explicit stack also handles long chains in imported topology files.
export function rankRemovals(index, anchor) {
  if (!index.has(anchor)) return [];
  const visited = new Map();
  const stack = [];
  const ranked = [];
  function enter(id) {
    const order = visited.size;
    visited.set(id, order);
    stack.push({ id, order, low: order, next: 0, size: 1, disconnected: 0 });
  }

  enter(anchor);
  while (stack.length) {
    const current = stack.at(-1);
    const neighbors = index.get(current.id);
    if (current.next < neighbors.length) {
      const { id } = neighbors[current.next++];
      if (!visited.has(id)) enter(id);
      else current.low = Math.min(current.low, visited.get(id));
      continue;
    }

    stack.pop();
    const parent = stack.at(-1);
    if (!parent) break;
    ranked.push({ id: current.id, disconnected: current.disconnected });
    parent.size += current.size;
    parent.low = Math.min(parent.low, current.low);
    // Only an edge reaching above the parent can bypass its removal.
    // Returning to the parent (even by a parallel edge) still counts as a cut.
    if (current.low >= parent.order) parent.disconnected += current.size;
  }
  return ranked.sort((a, b) => b.disconnected - a.disconnected || a.id.localeCompare(b.id));
}

const identity = (region, id) => JSON.stringify([region, id]);
const localId = id => splitLiveGraphId(id || '').localId;
const rowIdentity = row => identity(row.region, localId(row.graphId));
const nodeIdentity = node => identity(node.region, localId(node.liveNodeId));
const isIpImport = node => node.liveResourceType === 'target_ip' || isIpTargetRegistration(node.liveNodeId);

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

function classifyUnmatchedImports(nodes, { coverage = [], warnings = [] }, ambiguous) {
  const coverageByRegion = new Map(coverage.map(entry => [entry.region, entry]));
  const unseen = [];
  const unverified = [];
  for (const node of nodes) {
    const regionCoverage = coverageByRegion.get(node.region);
    const unavailable = regionCoverage?.unavailableTypes ?? [];
    const incomplete = coverage.length ? !regionCoverage || regionCoverage.failed || unavailable.includes('*')
      || unavailable.includes(node.liveResourceType) || (unavailable.length > 0 && !node.liveResourceType) : warnings.length > 0;
    if (ambiguous.has(node) || incomplete) {
      unverified.push(node);
    } else {
      unseen.push(node);
    }
  }
  return { unseen, unverified };
}

export function reviewPlan(rows, plan, profile, regions, graph = {}) {
  const imported = plan.nodes.filter(node => node.provenance === IMPORTED_FROM_LIVE
    && node.profile === profile && regions.includes(node.region));
  const ipImports = imported.filter(isIpImport);
  const otherImports = imported.filter(node => !isIpImport(node));
  const otherRows = rows.filter(row => !isIpTargetRegistration(row.graphId));
  const live = new Set(otherRows.map(rowIdentity));
  const represented = new Set(otherImports.map(nodeIdentity));
  const matchedRows = new Set(otherRows.filter(row => represented.has(rowIdentity(row))));
  const matchedNodes = new Set(otherImports.filter(node => live.has(nodeIdentity(node))));

  const registrations = new Map();
  const legacyPrefixes = new Map();
  for (const row of otherRows) {
    const local = localId(row.graphId);
    const key = targetRegistrationIdentity(row.region, local);
    if (key && !matchedRows.has(row)) indexCandidate(registrations, key, row);
    // Old plans clipped either unqualified or region-qualified IDs before saving.
    for (const id of [local, `${row.region}::${local}`]) {
      if (id.length > LEGACY_LIVE_ID_LENGTH) {
        indexCandidate(legacyPrefixes, identity(row.region, id.slice(0, LEGACY_LIVE_ID_LENGTH)), row);
      }
    }
  }
  matchUniqueCandidates(otherImports, node => {
    if (legacyPrefixes.has(legacyIdentity(node))) return;
    return registrations.get(targetRegistrationIdentity(node.region, node.liveNodeId));
  }, matchedNodes, matchedRows);
  matchUniqueCandidates(otherImports, node => {
    const candidates = legacyPrefixes.get(legacyIdentity(node));
    if (candidates?.length !== 1 || !node.resourceId) return candidates;
    const [row] = candidates;
    if (typeof row.id === 'string' && row.id.trim().slice(0, MAX_PLANNING_RESOURCE_ID_LENGTH) === node.resourceId) {
      return candidates;
    }
  }, matchedNodes, matchedRows);

  // IP targets can share the same group, IP and port across Availability Zones.
  // Never use a raw list index to match these registrations between scans.
  const ipByIdentity = new Map();
  const ipByBase = new Map();
  for (const row of rows) {
    if (!isIpTargetRegistration(row.graphId)) continue;
    const base = targetRegistrationBase(row.graphId);
    if (base) indexCandidate(ipByBase, identity(row.region, base), row);
    const key = targetRegistrationIdentity(row.region, row.graphId, row.targetAvailabilityZone);
    if (key) indexCandidate(ipByIdentity, key, row);
  }
  const ipImportsByBase = new Map();
  for (const node of ipImports) {
    indexCandidate(ipImportsByBase, identity(node.region, targetRegistrationBase(node.liveNodeId)), node);
  }
  matchUniqueCandidates(ipImports, node => {
    const base = identity(node.region, targetRegistrationBase(node.liveNodeId));
    // If both captures omitted the zone, only a unique unqualified registration is comparable.
    if (node.targetAvailabilityZone === '' && (ipByBase.get(base)?.length !== 1 || ipImportsByBase.get(base)?.length !== 1)) return;
    return ipByIdentity.get(targetRegistrationIdentity(node.region, node.liveNodeId, node.targetAvailabilityZone));
  }, matchedNodes, matchedRows);

  const ambiguous = new Set(ipImports.filter(node => {
    if (matchedNodes.has(node)) return false;
    const base = targetRegistrationBase(node.liveNodeId);
    if (!base) return true;
    const candidates = ipByBase.get(identity(node.region, base)) || [];
    return candidates.some(row => !node.targetAvailabilityZone || !row.targetAvailabilityZone
      || node.targetAvailabilityZone === row.targetAvailabilityZone);
  }));

  return {
    unplanned: rows.filter(row => !matchedRows.has(row)),
    ...classifyUnmatchedImports(imported.filter(node => !matchedNodes.has(node)), graph, ambiguous),
    local: plan.nodes.filter(node => !node.provenance)
  };
}

export function coverageGroups(coverage) {
  return [
    { key: 'unplanned', title: 'Scanned resources without confirmed links', items: coverage.unplanned },
    { key: 'unseen', title: 'Imported resources unseen in this scan', items: coverage.unseen },
    { key: 'unverified', title: 'Could not verify', items: coverage.unverified,
      description: 'Incomplete inventory or uncertain registration identity prevents verification.' },
    { key: 'local', title: 'Locally designed services', items: coverage.local }
  ];
}

export function filterCoverageItems(items, query, resourceType) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return items;
  return items.filter(item => {
    const fields = [item.name, item.id, item.resourceId, item.graphId, item.liveNodeId,
      resourceType(item), item.region, item.targetAvailabilityZone].filter(Boolean).join(' ').toLowerCase();
    return terms.every(term => fields.includes(term));
  });
}

// Connected components use the same bidirectional interpretation as simulation.
// Keep this linear even when the scan has thousands of isolated resources.
export function connectionGroups(index) {
  const seen = new Set();
  const groups = [];
  for (const id of index.keys()) {
    if (seen.has(id)) continue;
    const ids = [id];
    seen.add(id);
    let edges = 0;
    for (const current of ids) {
      for (const step of index.get(current)) {
        if (step.forward) edges++;
        if (!seen.has(step.id)) {
          ids.push(step.id);
          seen.add(step.id);
        }
      }
    }
    groups.push({ ids, edges });
  }
  return groups.sort((a, b) => b.ids.length - a.ids.length || b.edges - a.edges);
}
