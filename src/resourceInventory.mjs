import { liveNodeRegion, splitLiveGraphId } from './liveRegions.mjs';
import { getLiveTopologyNodeType } from './liveTopologyFilter.mjs';
import { capturedTargetAvailabilityZone } from './targetRegistration.mjs';

const registrationTypes = new Set(['target_ec2', 'target_ip', 'target_lambda', 'target_alb']);

export function inventoryResourceId(
  data,
  localId = splitLiveGraphId(data.id || '').localId,
  type = getLiveTopologyNodeType(data)
) {
  if (data.resourceId) return data.resourceId;
  // The graph keys each registration by target group, target, port and index.
  if (registrationTypes.has(type) && data.label) return data.label;
  const prefix = `${type}-`;
  return localId.startsWith(prefix) ? localId.slice(prefix.length) : localId;
}

export function resourceInventoryRows(nodes, context, services) {
  return nodes.map((node) => {
    const data = node.data || node;
    const type = getLiveTopologyNodeType(data);
    const id = inventoryResourceId(data);
    const service = services[type];
    return {
      graphId: data.id,
      name: data.label || id,
      id,
      type: service?.heading || type || 'AWS resource',
      region: liveNodeRegion(data, context?.regions?.length === 1 ? context.region : ''),
      profile: context?.profile,
      color: service?.fallbackColor,
      ...(type === 'target_ip' ? { targetAvailabilityZone: capturedTargetAvailabilityZone(data) } : {})
    };
  });
}

export function csvCell(value) {
  let text = String(value ?? '');
  if (/^\s*[=+@-]|^[\t\r\n]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function resourceInventoryCsv(resources) {
  const rows = [['Name', 'Resource ID', 'Type', 'Region', 'Profile']];
  for (const { name, id, type, region, profile } of resources) {
    rows.push([name, id, type, region, profile]);
  }
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function relationshipCsv(resources, edges, describe) {
  const byId = new Map(resources.map(row => [row.graphId, row]));
  const rows = [['From', 'From ID', 'From region', 'Relationship', 'To', 'To ID', 'To region', 'Profile', 'From graph ID', 'To graph ID']];
  for (const edge of edges) {
    const source = byId.get(edge.data.source);
    const target = byId.get(edge.data.target);
    if (!source || !target) continue;
    rows.push([source.name, source.id, source.region, describe(edge), target.name, target.id,
      target.region, source.profile, source.graphId, target.graphId]);
  }
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export { connectionCounts } from './liveTopologyFilter.mjs';

// A small, bounded navigation history for the current scan, independent of
// filters and AWS identifiers that may be repeated in other regions.
export function visitResource(history, graphId) {
  if (history.ids[history.index] === graphId) return history;
  const ids = [...history.ids.slice(0, history.index + 1), graphId].slice(-40);
  return { ids, index: ids.length - 1 };
}

export function resourceReport(node, context, graph, describe) {
  const byId = new Map(graph.nodes.map(({ data }) => [data.id, data]));
  const region = context.regions?.length === 1 ? context.regions[0] : '';
  const identity = data => ({
    graphId: data.id, resourceId: inventoryResourceId(data), name: data.label || inventoryResourceId(data),
    type: getLiveTopologyNodeType(data), region: liveNodeRegion(data, region)
  });
  const connections = [];
  for (const edge of graph.edges) {
    const { id, source, target } = edge.data;
    if (source !== node.id && target !== node.id) continue;
    const other = byId.get(source === node.id ? target : source);
    if (!other) continue;
    connections.push({
      id, direction: source === node.id ? 'outgoing' : 'incoming',
      relationship: describe(edge), resource: identity(other)
    });
  }
  return {
    version: 1, origin: context.origin, capturedAt: context.loadedAt, profile: context.profile,
    warningCount: graph.warnings?.length || 0,
    resource: { ...identity(node), details: node.details || {} }, connections
  };
}
