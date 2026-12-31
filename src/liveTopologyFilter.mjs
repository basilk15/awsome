import { liveNodeRegion, splitLiveGraphId } from './liveRegions.mjs';

/**
 * Helpers for narrowing the AWS live-topology response before it is rendered.
 * The functions deliberately keep Cytoscape-shaped node and edge objects intact
 * so selections and resource details continue to work in the UI.
 */

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  return '';
}

function normalise(value) {
  return text(value).trim().toLocaleLowerCase();
}

function dataFor(element) {
  if (!isRecord(element)) return {};
  return isRecord(element.data) ? element.data : element;
}

function detailSearchText(value, seen = new WeakSet()) {
  const primitive = text(value);
  if (primitive) return primitive;
  if (!isRecord(value) && !Array.isArray(value)) return '';
  if (seen.has(value)) return '';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => detailSearchText(item, seen)).filter(Boolean).join(' ');
  }

  return Object.entries(value).flatMap(([key, item]) => [key, detailSearchText(item, seen)]).join(' ');
}

/**
 * Gets a node's resource type, including the type encoded in AWS-style ids
 * such as `ec2-i-123` when the backend did not return an explicit type.
 */
export function getLiveTopologyNodeType(node) {
  const data = dataFor(node);
  const explicitType = text(data.type).trim();
  if (explicitType) return explicitType;

  const { localId: id } = splitLiveGraphId(text(data.id).trim());
  const separator = id.indexOf('-');
  return separator > 0 ? id.slice(0, separator) : '';
}

/**
 * Returns a normalised Set suitable for storing the UI's type-filter state.
 * Empty, non-string values are ignored and casing is made irrelevant.
 */
export function normaliseLiveTopologyTypes(selectedTypes) {
  const values = selectedTypes instanceof Set
    ? [...selectedTypes]
    : Array.isArray(selectedTypes)
      ? selectedTypes
      : typeof selectedTypes === 'string'
        ? [selectedTypes]
        : [];
  return new Set(values.map(normalise).filter(Boolean));
}

// Quoted values may contain spaces. Only the supported prefixes have syntax,
// so an ARN, IPv6 address or port in an ordinary search remains literal.
function queryTerms(query) {
  const raw = normalise(query).match(/(?:[^\s"]+|"[^"]*"?)+/g) || [];
  return raw.map(token => {
    const exclude = token.startsWith('-') && token.length > 1;
    const value = exclude ? token.slice(1) : token;
    const field = /^(name|id|type|region|detail|links):(.+)$/.exec(value);
    const term = (field ? field[2] : value).replaceAll('"', '');
    if (field?.[1] === 'links') {
      const comparison = /^(>=|<=|<|>|=)?(\d+)$/.exec(term);
      if (comparison) return { field: 'links', test: comparison[1], term: Number(comparison[2]), exclude };
      return { field: 'any', term: value, exclude };
    }
    return { field: field?.[1] || 'any', term, exclude };
  }).filter(item => item.term !== '');
}

export function connectionCounts(graph) {
  const counts = new Map((graph?.nodes || []).map(node => [dataFor(node).id, 0]));
  for (const edge of graph?.edges || []) {
    const { source, target } = dataFor(edge);
    if (!source || !target || !counts.has(source) || !counts.has(target)) continue;
    counts.set(source, counts.get(source) + 1);
    if (target !== source) counts.set(target, counts.get(target) + 1);
  }
  return counts;
}

function compareCount(count, test, value) {
  if (count == null) return false;
  if (test === '>') return count > value;
  if (test === '<') return count < value;
  if (test === '>=') return count >= value;
  if (test === '<=') return count <= value;
  return count === value;
}

// Compile once per query. Expensive property traversal is only needed for
// general or detail terms, after cheaper selection and region checks.
function nodeMatcher({ query, selectedTypes, selectedRegions, includedIds, services, counts, defaultRegion }, graph) {
  const types = normaliseLiveTopologyTypes(selectedTypes);
  const regions = normaliseLiveTopologyTypes(selectedRegions);
  const terms = queryTerms(query);
  const links = counts ?? (terms.some(item => item.field === 'links') ? connectionCounts(graph) : null);
  const fallback = defaultRegion || (graph?.regions?.length === 1 ? graph.regions[0] : '');
  return node => {
    const data = dataFor(node);
    const id = text(data.id).trim();
    if (!id || (includedIds && !includedIds.has(id))) return false;
    if (!types.size && !regions.size && !terms.length) return true;
    const key = getLiveTopologyNodeType(node);
    const type = normalise(key);
    if (types.size && !types.has(type)) return false;
    const region = normalise(liveNodeRegion(data, fallback));
    if (regions.size && !regions.has(region)) return false;
    if (!terms.length) return true;
    const heading = normalise(services?.[key]?.heading);
    const label = normalise(data.label);
    const ids = normalise([id, data.resourceId].join(' '));
    let details;
    let combined;
    return terms.every(({ field, term, test, exclude }) => {
      let match;
      if (field === 'links') match = compareCount(links.get(id), test, term);
      else if (field === 'name') match = label.includes(term);
      else if (field === 'id') match = ids.includes(term);
      else if (field === 'type') match = type === term || heading === term;
      else if (field === 'region') match = region.includes(term);
      else {
        details ??= normalise(detailSearchText(data.details));
        if (field === 'detail') match = details.includes(term);
        else {
          combined ??= [label, ids, type, heading, region, details].join(' ');
          match = combined.includes(term);
        }
      }
      return match !== exclude;
    });
  };
}

export function matchesLiveTopologyNode(node, filters = {}) {
  return nodeMatcher(filters)(node);
}

/**
 * Narrows a live topology without mutating its original nodes or edges. Only
 * edges connecting two retained nodes are returned; dangling edges are ignored.
 */
export function filterLiveTopologyGraph(graph, filters = {}) {
  const source = isRecord(graph) ? graph : {};
  const nodes = Array.isArray(source.nodes) ? source.nodes : [];
  const edges = Array.isArray(source.edges) ? source.edges : [];
  const retainedNodes = nodes.filter(nodeMatcher(filters, graph));
  const retainedNodeIds = new Set(retainedNodes.map((node) => text(dataFor(node).id).trim()));
  const retainedEdges = edges.filter((edge) => {
    const data = dataFor(edge);
    if (filters.edgeIds && !filters.edgeIds.has(data.id)) return false;
    const sourceId = text(data.source).trim();
    const targetId = text(data.target).trim();
    return Boolean(sourceId && targetId && retainedNodeIds.has(sourceId) && retainedNodeIds.has(targetId));
  });

  return { ...source, nodes: retainedNodes, edges: retainedEdges };
}
