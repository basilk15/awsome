import { liveNodeRegion, splitLiveGraphId } from '../liveRegions.mjs';
import { getLiveTopologyNodeType } from '../liveTopologyFilter.mjs';
import { inventoryResourceId } from '../resourceInventory.mjs';
import { capturedTargetAvailabilityZone, isIpTargetRegistration, targetRegistrationBase, targetRegistrationIdentity } from '../targetRegistration.mjs';

export const PLANNING_CANVAS_SIZE = 3000;
export const DEFAULT_NODE_WIDTH = 168;
export const DEFAULT_NODE_HEIGHT = 84;
export const IMPORTED_FROM_LIVE = 'imported-from-live';

export const LIVE_SERVICE_DEFINITIONS = {
  vpc: { category: 'Networking', name: 'Amazon VPC', key: 'vpc', color: '#7b3fe4' },
  subnet: { category: 'Networking', name: 'VPC Subnet', key: 'subnet', color: '#8f67d8' },
  ec2: { category: 'Compute', name: 'Amazon EC2', key: 'ec2', color: '#ec7211' },
  rds: { category: 'Database', name: 'Amazon RDS', key: 'rds', color: '#3b48cc' },
  sg: { category: 'Security', name: 'Security Group', key: 'sg', color: '#64748b' },
  igw: { category: 'Networking', name: 'Internet Gateway', key: 'igw', color: '#2f855a' },
  nat: { category: 'Networking', name: 'NAT Gateway', key: 'nat', color: '#0f9f9a' },
  route_table: { category: 'Networking', name: 'Route Table', key: 'route_table', color: '#475569' },
  vpc_endpoint: { category: 'Networking', name: 'VPC Endpoint', key: 'vpc_endpoint', color: '#2563eb' },
  vpc_peering: { category: 'Networking', name: 'VPC Peering Connection', key: 'vpc_peering', color: '#0284c7' },
  egress_only_igw: { category: 'Networking', name: 'Egress-only Internet Gateway', key: 'egress_only_igw', color: '#0f766e' },
  transit_gateway: { category: 'Networking', name: 'Transit Gateway', key: 'transit', color: '#7c3aed' },
  transit_gateway_attachment: { category: 'Networking', name: 'Transit Gateway Attachment', key: 'transit_gateway_attachment', color: '#a855f7' },
  transit_gateway_route_table: { category: 'Networking', name: 'Transit Gateway Route Table', key: 'transit_gateway_route_table', color: '#6d28d9' },
  alb: { category: 'Networking', name: 'Application Load Balancer', key: 'alb', color: '#8c4fff' },
  nlb: { category: 'Networking', name: 'Network Load Balancer', key: 'nlb', color: '#5b5fc7' },
  listener: { category: 'Networking', name: 'Load Balancer Listener', key: 'listener', color: '#4f46e5' },
  listener_rule: { category: 'Networking', name: 'Listener Rule', key: 'listener_rule', color: '#6366f1' },
  target_group: { category: 'Networking', name: 'Load Balancer Target Group', key: 'target_group', color: '#7c3aed' },
  target_ec2: { category: 'Compute', name: 'Registered EC2 Target', key: 'target_ec2', color: '#ec7211' },
  target_ip: { category: 'Networking', name: 'Registered IP Target', key: 'target_ip', color: '#0f766e' },
  target_lambda: { category: 'Compute', name: 'Registered Lambda Target', key: 'target_lambda', color: '#ff9900' },
  target_alb: { category: 'Networking', name: 'Registered ALB Target', key: 'target_alb', color: '#8c4fff' }
};

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function uniqueId(base, usedIds) {
  // The planning document stores local IDs of up to 240 characters.
  let id = base.slice(0, 240);
  let suffix = 1;
  while (usedIds.has(id)) {
    const ending = `:${++suffix}`;
    id = base.slice(0, 240 - ending.length) + ending;
  }
  usedIds.add(id);
  return id;
}

function normalizeLiveNodes(graph, context) {
  const candidates = (Array.isArray(graph?.nodes) ? graph.nodes : []).flatMap((node) => {
    const data = node && typeof node.data === 'object' ? node.data : null;
    const liveNodeId = cleanString(data?.id);
    const liveResourceType = getLiveTopologyNodeType(data);
    if (!liveNodeId || !LIVE_SERVICE_DEFINITIONS[liveResourceType]) return [];
    const resourceId = cleanString(inventoryResourceId(data, splitLiveGraphId(liveNodeId).localId, liveResourceType));
    if (!resourceId) return [];
    const resourceLabel = cleanString(data.label) || resourceId;
    return [{
      liveNodeId,
      liveResourceType,
      resourceId,
      resourceLabel,
      ...(liveResourceType === 'target_ip' ? { targetAvailabilityZone: capturedTargetAvailabilityZone(data) } : {}),
      profile: cleanString(context?.profile) || 'default',
      region: cleanString(liveNodeRegion(data, context?.region)) || 'unknown'
    }];
  });

  candidates.sort((left, right) =>
    left.liveNodeId.localeCompare(right.liveNodeId)
    || left.liveResourceType.localeCompare(right.liveResourceType)
    || left.resourceLabel.localeCompare(right.resourceLabel)
  );

  const seen = new Set();
  return candidates.filter((node) => {
    if (seen.has(node.liveNodeId)) return false;
    seen.add(node.liveNodeId);
    return true;
  });
}

function normalizeLiveEdges(graph, nodeIdMap, nodeRegionMap, context) {
  const candidates = (Array.isArray(graph?.edges) ? graph.edges : []).flatMap((edge, index) => {
    const data = edge && typeof edge.data === 'object' ? edge.data : null;
    const liveSource = cleanString(data?.source);
    const liveTarget = cleanString(data?.target);
    if (!nodeIdMap.has(liveSource) || !nodeIdMap.has(liveTarget)) return [];
    const relationshipLabel = cleanString(data?.label) || 'AWS relationship';
    const sourceEdgeId = cleanString(data?.id) || `${liveSource}->${liveTarget}:${relationshipLabel}`;
    return [{
      sourceEdgeId,
      source: nodeIdMap.get(liveSource),
      target: nodeIdMap.get(liveTarget),
      label: relationshipLabel,
      profile: cleanString(context?.profile) || 'default',
      region: nodeRegionMap.get(liveSource) || cleanString(context?.region) || 'unknown',
      inputIndex: index
    }];
  });

  candidates.sort((left, right) =>
    left.sourceEdgeId.localeCompare(right.sourceEdgeId)
    || left.source.localeCompare(right.source)
    || left.target.localeCompare(right.target)
    || left.label.localeCompare(right.label)
    || left.inputIndex - right.inputIndex
  );

  const seen = new Set();
  return candidates.filter((edge) => {
    const signature = `${edge.sourceEdgeId}\u0000${edge.source}\u0000${edge.target}\u0000${edge.label}`;
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
}

function layoutPlanningGrid(nodes, canvasSize) {
  const margin = 50;
  const gap = 24;
  const usableSize = canvasSize - margin * 2;
  const preferredColumns = Math.min(Math.ceil(Math.sqrt(nodes.length)), Math.floor(usableSize / (DEFAULT_NODE_WIDTH + gap)));
  const maxColumns = Math.max(1, Math.floor(usableSize / DEFAULT_NODE_WIDTH));
  const maxRows = Math.max(1, Math.floor(usableSize / DEFAULT_NODE_HEIGHT));
  const columns = Math.min(maxColumns, Math.max(preferredColumns, Math.ceil(nodes.length / maxRows)));
  const rows = Math.ceil(nodes.length / columns);
  const xStep = Math.min(DEFAULT_NODE_WIDTH + gap, (usableSize - DEFAULT_NODE_WIDTH) / Math.max(1, columns - 1));
  const yStep = Math.min(DEFAULT_NODE_HEIGHT + gap, (usableSize - DEFAULT_NODE_HEIGHT) / Math.max(1, rows - 1));

  return nodes.map((node, index) => ({
    ...node,
    x: Math.round(margin + (index % columns) * xStep),
    y: Math.round(margin + Math.floor(index / columns) * yStep)
  }));
}

export function layoutPlanningNodes(nodes, edges, canvasSize = PLANNING_CANVAS_SIZE) {
  const orderedNodes = [...nodes].sort((left, right) => left.id.localeCompare(right.id));
  const nodeIds = new Set(orderedNodes.map((node) => node.id));
  const outgoing = new Map(orderedNodes.map((node) => [node.id, []]));
  const indegree = new Map(orderedNodes.map((node) => [node.id, 0]));

  for (const edge of edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) continue;
    outgoing.get(edge.source).push(edge.target);
    indegree.set(edge.target, indegree.get(edge.target) + 1);
  }
  for (const targets of outgoing.values()) targets.sort();

  const ranks = new Map(orderedNodes.map((node) => [node.id, 0]));
  const queue = orderedNodes.filter((node) => indegree.get(node.id) === 0).map((node) => node.id);
  const processed = new Set();
  while (queue.length) {
    queue.sort();
    const id = queue.shift();
    if (processed.has(id)) continue;
    processed.add(id);
    for (const target of outgoing.get(id)) {
      ranks.set(target, Math.max(ranks.get(target), ranks.get(id) + 1));
      indegree.set(target, indegree.get(target) - 1);
      if (indegree.get(target) === 0) queue.push(target);
    }
  }

  // Cycles have no topological root. Keep them deterministic in a final layer.
  const highestRank = Math.max(0, ...ranks.values());
  orderedNodes.filter((node) => !processed.has(node.id)).forEach((node) => {
    ranks.set(node.id, highestRank + 1);
  });

  const layers = new Map();
  for (const node of orderedNodes) {
    const rank = ranks.get(node.id);
    if (!layers.has(rank)) layers.set(rank, []);
    layers.get(rank).push(node);
  }

  const marginX = 100;
  const marginY = 100;
  const maxRank = Math.max(0, ...layers.keys());
  const usableX = Math.max(0, canvasSize - (marginX * 2) - DEFAULT_NODE_WIDTH);
  const usableY = Math.max(0, canvasSize - (marginY * 2) - DEFAULT_NODE_HEIGHT);
  const xStep = maxRank ? Math.min(260, usableX / maxRank) : 0;
  if (maxRank && xStep < DEFAULT_NODE_WIDTH) return layoutPlanningGrid(nodes, canvasSize);
  const positions = new Map();

  for (const [rank, layerNodes] of [...layers.entries()].sort(([a], [b]) => a - b)) {
    const x = marginX + (xStep * rank);
    const yStep = layerNodes.length > 1 ? Math.min(150, usableY / (layerNodes.length - 1)) : 0;
    if (layerNodes.length > 1 && yStep < DEFAULT_NODE_HEIGHT) return layoutPlanningGrid(nodes, canvasSize);
    layerNodes.forEach((node, index) => {
      positions.set(node.id, {
        x: Math.round(Math.min(canvasSize - DEFAULT_NODE_WIDTH - 10, Math.max(10, x))),
        y: Math.round(Math.min(canvasSize - DEFAULT_NODE_HEIGHT - 10, Math.max(10, marginY + (index * yStep))))
      });
    });
  }

  return nodes.map((node) => ({ ...node, ...positions.get(node.id) }));
}

export function convertLiveTopologyToPlan(graph, context = {}) {
  const normalizedNodes = normalizeLiveNodes(graph, context);
  const usedNodeIds = new Set();
  const nodeIdMap = new Map();
  const nodeRegionMap = new Map(normalizedNodes.map((node) => [node.liveNodeId, node.region]));
  const nodes = normalizedNodes.map((node) => {
    const id = uniqueId(`live:${node.liveNodeId}`, usedNodeIds);
    nodeIdMap.set(node.liveNodeId, id);
    return {
      id,
      serviceKey: LIVE_SERVICE_DEFINITIONS[node.liveResourceType].key,
      x: 0,
      y: 0,
      width: DEFAULT_NODE_WIDTH,
      height: DEFAULT_NODE_HEIGHT,
      name: node.resourceLabel.slice(0, 160),
      provenance: IMPORTED_FROM_LIVE,
      originalResourceLabel: node.resourceLabel,
      resourceId: node.resourceId,
      liveResourceType: node.liveResourceType,
      liveNodeId: node.liveNodeId,
      ...(node.targetAvailabilityZone !== undefined ? { targetAvailabilityZone: node.targetAvailabilityZone } : {}),
      profile: node.profile,
      region: node.region
    };
  });

  const normalizedEdges = normalizeLiveEdges(graph, nodeIdMap, nodeRegionMap, context);
  const usedEdgeIds = new Set();
  const edges = normalizedEdges.map((edge) => ({
    id: uniqueId(`live-edge:${edge.sourceEdgeId}`, usedEdgeIds),
    source: edge.source,
    target: edge.target,
    label: edge.label,
    provenance: IMPORTED_FROM_LIVE,
    sourceEdgeId: edge.sourceEdgeId,
    profile: edge.profile,
    region: edge.region
  }));

  return { nodes: layoutPlanningNodes(nodes, edges), edges };
}

function importedNodeIdentity(node) {
  if (node?.provenance !== IMPORTED_FROM_LIVE) return '';
  if (node.liveResourceType === 'target_ip' || isIpTargetRegistration(node.liveNodeId)) {
    const registration = importedRegistrationIdentity(node);
    return registration ? JSON.stringify([registration, splitLiveGraphId(node.liveNodeId).localId]) : '';
  }
  const resourceIdentity = splitLiveGraphId(cleanString(node.liveNodeId)).localId
    || `${cleanString(node.liveResourceType)}\u0000${cleanString(node.resourceId)}`;
  return `${cleanString(node.profile)}\u0000${cleanString(node.region)}\u0000${resourceIdentity}`;
}

function importedRegistrationIdentity(node) {
  if (node?.provenance !== IMPORTED_FROM_LIVE) return '';
  const registration = targetRegistrationIdentity(cleanString(node.region), node.liveNodeId, node.targetAvailabilityZone);
  return registration ? JSON.stringify([cleanString(node.profile), registration]) : '';
}

function importedIpBaseIdentity(node) {
  if (node?.provenance !== IMPORTED_FROM_LIVE || !isIpTargetRegistration(node.liveNodeId)) return '';
  const base = targetRegistrationBase(node.liveNodeId);
  return base ? JSON.stringify([cleanString(node.profile), cleanString(node.region), base]) : '';
}

function indexUniqueIds(items, identify) {
  const ids = new Map();
  for (const item of items) {
    const key = identify(item);
    if (key) ids.set(key, ids.has(key) ? null : item.id);
  }
  return ids;
}

function importedEdgeSource(edge) {
  const { region, localId } = splitLiveGraphId(cleanString(edge.sourceEdgeId));
  return { region: region || cleanString(edge.region), localId };
}

function importedEdgeIdentity(edge) {
  if (edge?.provenance !== IMPORTED_FROM_LIVE) return '';
  const { region, localId } = importedEdgeSource(edge);
  const relationshipIdentity = localId
    || `${cleanString(edge.source)}\u0000${cleanString(edge.target)}\u0000${cleanString(edge.label)}`;
  return `${cleanString(edge.profile)}\u0000${region}\u0000${relationshipIdentity}`;
}

function importedRegistrationEdgeIdentity(edge) {
  if (edge?.provenance !== IMPORTED_FROM_LIVE) return '';
  const { region, localId } = importedEdgeSource(edge);
  return localId.startsWith('edge-target-group-target-')
    ? JSON.stringify([cleanString(edge.profile), region, edge.source, edge.target])
    : '';
}

function legacyEdgeKey(edge, region, localId) {
  return JSON.stringify([cleanString(edge.profile), region, edge.source, edge.target, localId]);
}

function restoreLegacyEdgeIds(existingEdges, incomingEdges) {
  const oldLimit = 320;
  const incomingIdentities = new Set(incomingEdges.map(importedEdgeIdentity));
  const legacyEdges = new Map();
  for (const edge of existingEdges) {
    if (edge.provenance !== IMPORTED_FROM_LIVE || edge.sourceEdgeId?.length !== oldLimit
      || incomingIdentities.has(importedEdgeIdentity(edge))) continue;
    const { region, localId } = importedEdgeSource(edge);
    const key = legacyEdgeKey(edge, region, localId);
    if (!legacyEdges.has(key)) legacyEdges.set(key, []);
    legacyEdges.get(key).push(edge);
  }
  if (!legacyEdges.size) return [...existingEdges];

  const replacements = new Map();
  for (const edge of incomingEdges) {
    if (edge.provenance !== IMPORTED_FROM_LIVE) continue;
    const { region, localId } = importedEdgeSource(edge);
    // Single-region and multi-region scans used the same cap, including any region prefix.
    const prefixLengths = region ? [oldLimit, oldLimit - region.length - 2] : [oldLimit];
    const matches = prefixLengths.filter((length) => length > 0 && localId.length > length).flatMap((length) =>
      legacyEdges.get(legacyEdgeKey(edge, region, localId.slice(0, length))) || []
    );
    for (const match of matches) {
      const originalRegion = splitLiveGraphId(match.sourceEdgeId).region;
      const sourceEdgeId = originalRegion ? `${originalRegion}::${localId}` : localId;
      replacements.set(match, matches.length === 1 && !replacements.has(match) ? sourceEdgeId : null);
    }
  }

  return existingEdges.map((edge) => {
    const sourceEdgeId = replacements.get(edge);
    return sourceEdgeId ? { ...edge, sourceEdgeId } : edge;
  });
}

export const PLANNING_NODE_GAP = 24;

export function overlapsAny(node, existingNodes) {
  const gap = PLANNING_NODE_GAP;
  return existingNodes.some((existing) =>
    node.x < existing.x + (existing.width || DEFAULT_NODE_WIDTH) + gap
    && node.x + (node.width || DEFAULT_NODE_WIDTH) + gap > existing.x
    && node.y < existing.y + (existing.height || DEFAULT_NODE_HEIGHT) + gap
    && node.y + (node.height || DEFAULT_NODE_HEIGHT) + gap > existing.y
  );
}

function findOpenPosition(node, placedNodes) {
  if (!overlapsAny(node, placedNodes)) return node;
  for (let y = 100; y <= PLANNING_CANVAS_SIZE - DEFAULT_NODE_HEIGHT - 10; y += 132) {
    for (let x = 100; x <= PLANNING_CANVAS_SIZE - DEFAULT_NODE_WIDTH - 10; x += 216) {
      const candidate = { ...node, x, y };
      if (!overlapsAny(candidate, placedNodes)) return candidate;
    }
  }
  return node;
}

export function mergePlanningGraphs(existingPlan, importedPlan) {
  const existingNodes = Array.isArray(existingPlan?.nodes) ? existingPlan.nodes : [];
  const existingEdges = Array.isArray(existingPlan?.edges) ? existingPlan.edges : [];
  const incomingNodes = Array.isArray(importedPlan?.nodes) ? importedPlan.nodes : [];
  const incomingEdges = Array.isArray(importedPlan?.edges) ? importedPlan.edges : [];
  const nodes = [...existingNodes];
  const usedNodeIds = new Set(nodes.map((node) => node.id));
  const identityToNodeId = new Map(nodes.map((node) => [importedNodeIdentity(node), node.id]).filter(([identity]) => identity));
  const existingRegistrations = indexUniqueIds(existingNodes, importedRegistrationIdentity);
  const incomingRegistrations = indexUniqueIds(incomingNodes, importedRegistrationIdentity);
  const existingIpBases = indexUniqueIds(existingNodes, importedIpBaseIdentity);
  const incomingIpBases = indexUniqueIds(incomingNodes, importedIpBaseIdentity);
  const incomingIdMap = new Map();

  for (const incoming of incomingNodes) {
    const identity = importedNodeIdentity(incoming);
    const registration = importedRegistrationIdentity(incoming);
    const base = importedIpBaseIdentity(incoming);
    const uniqueRegistration = incoming.targetAvailabilityZone !== '' || (existingIpBases.get(base) && incomingIpBases.get(base));
    const existingId = identityToNodeId.get(identity)
      || (uniqueRegistration && incomingRegistrations.get(registration) && existingRegistrations.get(registration));
    if (existingId) {
      incomingIdMap.set(incoming.id, existingId);
      continue;
    }
    const id = uniqueId(incoming.id, usedNodeIds);
    const placed = findOpenPosition({ ...incoming, id }, nodes);
    nodes.push(placed);
    incomingIdMap.set(incoming.id, id);
    if (identity) identityToNodeId.set(identity, id);
  }

  const mappedEdges = incomingEdges.flatMap((incoming) => {
    const source = incomingIdMap.get(incoming.source);
    const target = incomingIdMap.get(incoming.target);
    return source && target ? [{ ...incoming, source, target }] : [];
  });
  const edges = restoreLegacyEdgeIds(existingEdges, mappedEdges);
  const usedEdgeIds = new Set(edges.map((edge) => edge.id));
  const edgeIdentities = new Set(edges.map(importedEdgeIdentity).filter(Boolean));
  const existingMemberships = indexUniqueIds(edges, importedRegistrationEdgeIdentity);
  const incomingMemberships = indexUniqueIds(mappedEdges, importedRegistrationEdgeIdentity);
  for (const edge of mappedEdges) {
    const identity = importedEdgeIdentity(edge);
    const registration = importedRegistrationEdgeIdentity(edge);
    const existingMembership = existingMemberships.get(registration);
    const useMembership = incomingMemberships.get(registration) && existingMembership !== null;
    if (useMembership ? existingMembership : identity && edgeIdentities.has(identity)) continue;
    edges.push({ ...edge, id: uniqueId(edge.id, usedEdgeIds) });
    if (identity) edgeIdentities.add(identity);
  }

  return { nodes, edges };
}

export function topologyPlanName(context, scope, existingNames = []) {
  const sample = context.origin === 'sample' || context.sample;
  const prefix = scope === 'path' ? 'Traced path · ' : scope === 'filtered' || context.filtered ? 'Filtered · ' : '';
  const region = context.regions?.length > 1 ? context.regions.length + ' regions' : context.region;
  const source = sample
    ? context.title || 'Sample topology'
    : [context.profile, region, context.loadedAt?.slice(0, 10)].filter(Boolean).join(' · ') || 'AWS topology';
  const base = (prefix + source).slice(0, 120).trimEnd();
  const taken = new Set(existingNames);
  let name = base;
  for (let i = 2; taken.has(name); i++) {
    const suffix = ' (' + i + ')';
    name = base.slice(0, 120 - suffix.length).trimEnd() + suffix;
  }
  return name;
}
