import { graphRegions, liveNodeRegion } from './liveRegions.mjs';
import { getLiveTopologyNodeType } from './liveTopologyFilter.mjs';

export const MAX_TOPOLOGY_BYTES = 32 * 1024 * 1024;
export const TOPOLOGY_FILE_SCHEMA = 'awsome/topology';
const FILTERED_NOTE = 'Only resources and connections visible at the time of export are included.';
const layouts = new Set(['reset', 'horizontal', 'vertical', 'grid']);

function requireValue(valid, message) {
  if (!valid) throw new Error(message);
}

function text(value, max, label) {
  requireValue(typeof value === 'string' && value.length <= max && !value.includes('\0'), 'Invalid ' + label + '.');
  return value;
}

function identity(value, ids) {
  const id = text(value, 2048, 'graph ID');
  requireValue(id.trim() && !ids.has(id) && !Object.hasOwn(Object.prototype, id), 'IDs must be unique and nonempty.');
  ids.add(id);
  return id;
}

function validPosition(value) {
  return Number.isFinite(value?.x) && Number.isFinite(value?.y) && Math.max(Math.abs(value.x), Math.abs(value.y)) <= 1e7;
}

function properties(details) {
  if (details === undefined) return {};
  requireValue(details && typeof details === 'object' && !Array.isArray(details), 'Expected a resource property list.');
  const clean = {};
  for (const [key, value] of Object.entries(details)) {
    requireValue(key.length <= 256 && !Object.hasOwn(Object.prototype, key), 'Invalid resource property name.');
    requireValue(typeof value === 'string' || Number.isFinite(value) || typeof value === 'boolean',
      'Expected a text, number or boolean property.');
    clean[key] = value;
  }
  return clean;
}

function readCoverage(items, regions) {
  const seen = new Set();
  requireValue(Array.isArray(items), 'Invalid scan coverage.');
  return items.map(item => {
    requireValue(regions.includes(item?.region) && !seen.has(item.region), 'Unexpected region in scan coverage.');
    seen.add(item.region);
    const { region, unavailableTypes = [], incompleteEdges = false, failed = false } = item;
    requireValue(Array.isArray(unavailableTypes) && unavailableTypes.every(value => typeof value === 'string')
      && typeof incompleteEdges === 'boolean' && typeof failed === 'boolean', 'Invalid scan coverage.');
    return { region, unavailableTypes, incompleteEdges, failed };
  });
}

// Rebuild a plain graph, never pass file-provided options, style or other
// renderer fields through to Cytoscape. Also accept native v1 snapshot files.
export function parseTopologyFile(json) {
  let source;
  try { source = JSON.parse(json); }
  catch { throw new Error('This file is not valid JSON.'); }
  const native = source?.schema === undefined && typeof source?.id === 'string' && typeof source.region === 'string';
  requireValue(source?.version === 1 && (native || source.schema === TOPOLOGY_FILE_SCHEMA),
    'Choose an awsome topology or saved scan JSON file. Architecture and Terraform files open in Planner.');
  const { graph } = source;
  requireValue(Array.isArray(graph?.nodes) && Array.isArray(graph.edges), 'The topology needs resources and connections.');
  requireValue(graph.nodes.length <= 10000 && graph.edges.length <= 40000, 'This file exceeds 10,000 resources or 40,000 connections.');
  const profile = text(source.profile, 256, 'profile').trim();
  const loadedAt = new Date(Number(source.capturedAt));
  requireValue(profile && /^\d{1,15}$/.test(String(source.capturedAt)) && Number.isFinite(loadedAt.getTime()), 'Invalid scan metadata.');
  const regions = graphRegions(graph, native ? source.region : '');
  requireValue(regions.length > 0 && regions.length <= 50 && regions.every(name => /^[a-z0-9-]{1,64}$/.test(name)),
    'Invalid region list.');
  const ids = new Set();
  const nodes = graph.nodes.map(item => {
    const data = item?.data;
    const id = identity(data?.id, ids);
    const type = getLiveTopologyNodeType(data);
    requireValue(/^[a-z][a-z0-9_]{0,63}$/.test(type) && !Object.hasOwn(Object.prototype, type), 'Invalid resource type.');
    const region = liveNodeRegion(data, regions.length === 1 ? regions[0] : '');
    requireValue(regions.includes(region), 'A resource is outside the declared region set.');
    const node = { data: {
      id, type, region, label: text(data.label ?? '', 4096, 'resource name'), details: properties(data.details)
    } };
    if (data.resourceId !== undefined) node.data.resourceId = text(data.resourceId, 2048, 'resource ID');
    if (!native) {
      requireValue(validPosition(item.position), 'Invalid resource position.');
      node.position = { x: item.position.x, y: item.position.y };
    }
    return node;
  });
  const nodeIds = new Set(ids);
  const edges = graph.edges.map(item => {
    const data = item?.data;
    const id = identity(data?.id, ids);
    requireValue(nodeIds.has(data.source) && nodeIds.has(data.target), 'A connection points to a missing resource.');
    return { data: { id, source: data.source, target: data.target, label: text(data.label ?? '', 4096, 'connection label') } };
  });
  const filtered = !native && source.filtered === true;
  const sample = !native && source.sample === true;
  requireValue(Array.isArray(graph.warnings) && graph.warnings.length <= 2000, 'Invalid inventory warnings.');
  const warnings = filtered ? [FILTERED_NOTE] : graph.warnings.map(warning => text(warning, 65536, 'inventory warning'));
  // A subset can never verify absence in its original scan.
  const coverage = filtered ? [] : readCoverage(graph.coverage ?? [], regions);
  const view = native ? {} : source.view ?? {};
  const pins = Array.isArray(view.pins) ? view.pins.filter(id => nodeIds.has(id)) : [];
  return {
    context: {
      origin: 'file', sample, filtered, profile, regions, region: regions.join(', '), loadedAt: loadedAt.toISOString(),
      title: sample ? 'Sample topology' : profile,
      layout: layouts.has(view.layout) ? view.layout : 'reset',
      showLabels: typeof view.showLabels === 'boolean' ? view.showLabels : !sample,
      pins
    },
    graph: { nodes, edges, regions, warnings, coverage }
  };
}

export function serializeTopologyFile(graph, context, { position, pins = new Set(), layout = 'reset', showLabels, filtered }) {
  const partial = Boolean(filtered || context.filtered);
  const nodes = graph.nodes.map(({ data }) => ({
    position: position(data.id),
    data: {
      id: data.id, label: data.label, type: getLiveTopologyNodeType(data), resourceId: data.resourceId,
      details: data.details, region: data.region
    }
  }));
  const edges = graph.edges.map(({ data: { id, source, target, label } }) => ({ data: { id, source, target, label } }));
  const json = JSON.stringify({
    schema: TOPOLOGY_FILE_SCHEMA, version: 1, profile: context.profile, capturedAt: Date.parse(context.loadedAt),
    sample: context.origin === 'sample' || context.sample === true, filtered: partial,
    view: { pins: nodes.filter(node => pins.has(node.data.id)).map(node => node.data.id), layout, showLabels },
    graph: {
      regions: graphRegions(graph, context.region), nodes, edges,
      warnings: partial ? [FILTERED_NOTE] : (graph.warnings || []), coverage: partial ? [] : (graph.coverage || [])
    }
  });
  requireValue(new TextEncoder().encode(json).length <= MAX_TOPOLOGY_BYTES,
    'This topology exceeds 32 MB. Filter it before exporting.');
  // Do not offer a file that can't be opened again, even for legacy scans.
  parseTopologyFile(json);
  return json;
}
