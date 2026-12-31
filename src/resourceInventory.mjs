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

function csvCell(value) {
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

export function connectionCounts(graph) {
  const counts = new Map(graph.nodes.map(({ data }) => [data.id, 0]));
  for (const { data: { source, target } } of graph.edges) {
    if (!counts.has(source) || !counts.has(target)) continue;
    counts.set(source, counts.get(source) + 1);
    if (target !== source) counts.set(target, counts.get(target) + 1);
  }
  return counts;
}
