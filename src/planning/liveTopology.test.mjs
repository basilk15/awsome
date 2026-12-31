import assert from 'node:assert/strict';
import test from 'node:test';
import { filterLiveTopologyGraph } from '../liveTopologyFilter.mjs';
import { createPlanningDocument, deserializePlanningDocument, serializePlanningDocument } from '../planningDocument.mjs';
import {
  convertLiveTopologyToPlan,
  IMPORTED_FROM_LIVE,
  mergePlanningGraphs,
  topologyPlanName,
  PLANNING_CANVAS_SIZE
} from './liveTopology.mjs';

const context = { profile: 'production', region: 'eu-west-1' };

const liveGraph = {
  nodes: [
    { data: { id: 'ec2-i-123', label: 'web-1', type: 'ec2' } },
    { data: { id: 'vpc-vpc-123', label: 'main-network', type: 'vpc' } },
    { data: { id: 'sg-sg-123', label: 'web-traffic', type: 'sg' } },
    { data: { id: 'subnet-subnet-123', label: 'public-a', type: 'subnet' } },
    { data: { id: 'rds-orders-db', label: 'orders-db', type: 'rds' } }
  ],
  edges: [
    { data: { id: 'vpc-subnet', source: 'vpc-vpc-123', target: 'subnet-subnet-123', label: 'contains' } },
    { data: { id: 'subnet-ec2', source: 'subnet-subnet-123', target: 'ec2-i-123', label: 'hosts' } },
    { data: { id: 'ec2-sg', source: 'ec2-i-123', target: 'sg-sg-123', label: 'secured-by' } },
    { data: { id: 'subnet-rds', source: 'subnet-subnet-123', target: 'rds-orders-db', label: 'contains-database' } }
  ]
};

test('converts every supported live resource and preserves snapshot metadata', () => {
  const plan = convertLiveTopologyToPlan(liveGraph, context);
  assert.equal(plan.nodes.length, 5);
  assert.deepEqual(new Set(plan.nodes.map((node) => node.serviceKey)), new Set(['vpc', 'subnet', 'ec2', 'rds', 'sg']));

  const ec2 = plan.nodes.find((node) => node.liveNodeId === 'ec2-i-123');
  assert.equal(ec2.name, 'web-1');
  assert.equal(ec2.originalResourceLabel, 'web-1');
  assert.equal(ec2.resourceId, 'i-123');
  assert.equal(ec2.liveResourceType, 'ec2');
  assert.equal(ec2.profile, 'production');
  assert.equal(ec2.region, 'eu-west-1');
  assert.equal(ec2.provenance, IMPORTED_FROM_LIVE);
  assert.equal(ec2.width, 168);
  assert.equal(ec2.height, 84);
});

test('converts the expanded live network resource set into persistable service keys', () => {
  const graph = {
    nodes: [
      { data: { id: 'igw-igw-1', type: 'igw', label: 'internet' } },
      { data: { id: 'nat-nat-1', type: 'nat', label: 'private-egress' } },
      { data: { id: 'route_table-rtb-1', type: 'route_table', label: 'public-routes' } },
      { data: { id: 'alb-alb-1', type: 'alb', label: 'web-alb' } },
      { data: { id: 'nlb-nlb-1', type: 'nlb', label: 'tcp-nlb' } }
    ],
    edges: []
  };

  const plan = convertLiveTopologyToPlan(graph, context);
  assert.deepEqual(
    new Set(plan.nodes.map((node) => node.serviceKey)),
    new Set(['igw', 'nat', 'route_table', 'alb', 'nlb'])
  );
  assert.equal(plan.nodes.every((node) => !('service' in node)), true);
});

test('imports load-balancer target groups and every registered target type', () => {
  const graph = {
    nodes: [
      { data: { id: 'target_group-web', type: 'target_group', label: 'web-targets' } },
      { data: { id: 'target_ec2-web-i-1', type: 'target_ec2', label: 'i-1' } },
      { data: { id: 'target_ip-web-10.0.0.10', type: 'target_ip', label: '10.0.0.10' } },
      { data: { id: 'target_lambda-web-worker', type: 'target_lambda', label: 'worker' } },
      { data: { id: 'target_alb-web-internal', type: 'target_alb', label: 'internal-alb' } }
    ],
    edges: [
      { data: { id: 'lb-group', source: 'target_group-web', target: 'target_ec2-web-i-1', label: 'registered EC2 target (HTTP; 8080; healthy)' } },
      { data: { id: 'group-ip', source: 'target_group-web', target: 'target_ip-web-10.0.0.10', label: 'registered IP target (HTTP; 8080; unhealthy; Target.Timeout)' } },
      { data: { id: 'group-lambda', source: 'target_group-web', target: 'target_lambda-web-worker', label: 'registered Lambda target' } },
      { data: { id: 'group-alb', source: 'target_group-web', target: 'target_alb-web-internal', label: 'registered Application Load Balancer target (HTTP; 443; healthy)' } }
    ]
  };

  const plan = convertLiveTopologyToPlan(graph, context);
  assert.deepEqual(
    new Set(plan.nodes.map((node) => node.serviceKey)),
    new Set(['target_group', 'target_ec2', 'target_ip', 'target_lambda', 'target_alb'])
  );
  assert.equal(plan.edges.length, 4);
  assert.equal(plan.edges.find((edge) => edge.sourceEdgeId === 'group-ip').label, 'registered IP target (HTTP; 8080; unhealthy; Target.Timeout)');
});

test('imports listener and rule routing without losing source or condition labels', () => {
  const graph = {
    nodes: [
      { data: { id: 'alb-web', type: 'alb', label: 'web' } },
      { data: { id: 'listener-https', type: 'listener', label: 'HTTPS:443' } },
      { data: { id: 'listener_rule-api', type: 'listener_rule', label: 'Rule 10', details: { Conditions: 'path-pattern: /api/*' } } },
      { data: { id: 'target_group-api', type: 'target_group', label: 'api' } }
    ],
    edges: [
      { data: { id: 'lb-listener', source: 'alb-web', target: 'listener-https', label: 'accepts traffic on listener' } },
      { data: { id: 'listener-rule', source: 'listener-https', target: 'listener_rule-api', label: 'evaluates priority 10' } },
      { data: { id: 'rule-group', source: 'listener_rule-api', target: 'target_group-api', label: 'forwards to target group (weight 80)' } }
    ]
  };
  const plan = convertLiveTopologyToPlan(graph, context);
  assert.deepEqual(new Set(plan.nodes.map((node) => node.serviceKey)), new Set(['alb', 'listener', 'listener_rule', 'target_group']));
  assert.equal(plan.edges.length, 3);
  assert.equal(plan.edges.find((edge) => edge.sourceEdgeId === 'rule-group').label, 'forwards to target group (weight 80)');
  assert.equal(plan.nodes.find((node) => node.liveResourceType === 'listener_rule').profile, 'production');
});

test('layout is deterministic, graph-ranked, bounded, and non-overlapping for an ordinary graph', () => {
  const first = convertLiveTopologyToPlan(liveGraph, context);
  const reordered = convertLiveTopologyToPlan({
    nodes: [...liveGraph.nodes].reverse(),
    edges: [...liveGraph.edges].reverse()
  }, context);
  assert.deepEqual(first, reordered);

  const byLiveId = new Map(first.nodes.map((node) => [node.liveNodeId, node]));
  assert.ok(byLiveId.get('vpc-vpc-123').x < byLiveId.get('subnet-subnet-123').x);
  assert.ok(byLiveId.get('subnet-subnet-123').x < byLiveId.get('ec2-i-123').x);
  for (const node of first.nodes) {
    assert.ok(node.x >= 0 && node.x + node.width <= PLANNING_CANVAS_SIZE);
    assert.ok(node.y >= 0 && node.y + node.height <= PLANNING_CANVAS_SIZE);
  }
  for (let leftIndex = 0; leftIndex < first.nodes.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < first.nodes.length; rightIndex += 1) {
      const left = first.nodes[leftIndex];
      const right = first.nodes[rightIndex];
      const overlaps = left.x < right.x + right.width
        && left.x + left.width > right.x
        && left.y < right.y + right.height
        && left.y + left.height > right.y;
      assert.equal(overlaps, false);
    }
  }
});

test('lays out a subnet with 64 EC2 instances without covering any service', () => {
  const subnet = { data: { id: 'subnet-subnet-1', type: 'subnet', label: 'Private subnet' } };
  const workers = Array.from({ length: 64 }, (_, index) => ({
    data: { id: `ec2-i-${index}`, type: 'ec2', label: `Worker ${index}` }
  }));
  const edges = workers.map(({ data }) => ({
    data: { id: `hosts-${data.id}`, source: subnet.data.id, target: data.id, label: 'hosts' }
  }));

  const plan = convertLiveTopologyToPlan({ nodes: [subnet, ...workers], edges }, context);
  assert.equal(plan.nodes.length, 65);
  assert.equal(plan.edges.length, 64);
  for (const [index, node] of plan.nodes.entries()) {
    assert.ok(node.x >= 0 && node.x + node.width <= PLANNING_CANVAS_SIZE);
    assert.ok(node.y >= 0 && node.y + node.height <= PLANNING_CANVAS_SIZE);
    const overlap = plan.nodes.slice(0, index).find((other) =>
      node.x < other.x + other.width && node.x + node.width > other.x
      && node.y < other.y + other.height && node.y + node.height > other.y
    );
    assert.ok(!overlap, `${node.name} overlaps ${overlap?.name}`);
  }
});

test('preserves valid relationship labels and direction with stable unique edge ids', () => {
  const graph = {
    nodes: liveGraph.nodes,
    edges: [
      ...liveGraph.edges,
      { data: { id: 'vpc-subnet', source: 'vpc-vpc-123', target: 'sg-sg-123', label: 'owns' } }
    ]
  };
  const plan = convertLiveTopologyToPlan(graph, context);
  assert.equal(plan.edges.length, 5);
  assert.equal(new Set(plan.edges.map((edge) => edge.id)).size, 5);
  const relationship = plan.edges.find((edge) => edge.sourceEdgeId === 'subnet-ec2');
  assert.equal(relationship.source, 'live:subnet-subnet-123');
  assert.equal(relationship.target, 'live:ec2-i-123');
  assert.equal(relationship.label, 'hosts');
  assert.equal(relationship.provenance, IMPORTED_FROM_LIVE);
});

test('append keeps planning work and deduplicates repeated live imports', () => {
  const imported = convertLiveTopologyToPlan(liveGraph, context);
  const manualNode = {
    id: 'lambda-manual',
    serviceKey: 'lambda',
    x: 20,
    y: 20,
    width: 168,
    height: 84,
    name: 'New worker'
  };
  const firstMerge = mergePlanningGraphs({ nodes: [manualNode], edges: [] }, imported);
  const renamedImportedId = firstMerge.nodes.find((node) => node.provenance === IMPORTED_FROM_LIVE).id;
  const editedFirstMerge = {
    ...firstMerge,
    nodes: firstMerge.nodes.map((node) => node.id === renamedImportedId ? { ...node, name: 'Edited in plan' } : node)
  };
  const repeatedMerge = mergePlanningGraphs(editedFirstMerge, imported);
  assert.equal(firstMerge.nodes.length, imported.nodes.length + 1);
  assert.equal(firstMerge.edges.length, imported.edges.length);
  assert.equal(repeatedMerge.nodes.length, editedFirstMerge.nodes.length);
  assert.equal(repeatedMerge.edges.length, editedFirstMerge.edges.length);
  assert.equal(repeatedMerge.nodes.find((node) => node.id === renamedImportedId).name, 'Edited in plan');
  assert.equal(repeatedMerge.nodes.find((node) => node.id === manualNode.id).name, 'New worker');
});

function targetRegistrationPlan(targets, regionPrefix = '') {
  const groupArn = 'arn:aws:elasticloadbalancing:eu-west-1:123456789012:targetgroup/web/0123456789abcdef';
  const source = `${regionPrefix}target_group-${groupArn}`;
  const nodes = [{ data: { id: source, type: 'target_group', label: 'Web targets' } }];
  const edges = [];
  for (const { ip, port, index, zone, health = 'healthy' } of targets) {
    const target = `${regionPrefix}target_ip-${groupArn}-${ip}-${port}-${index}`;
    nodes.push({ data: { id: target, type: 'target_ip', label: ip, ...(zone ? { details: { 'Availability Zone': zone } } : {}) } });
    edges.push({ data: {
      id: `${regionPrefix}edge-target-group-target-${groupArn}-${index}-${ip}`,
      source, target, label: `registered IP target (HTTP, ${port}, ${health})`
    } });
  }
  return convertLiveTopologyToPlan({ nodes, edges }, context);
}

test('append keeps plan edits when a scan returns the same targets in a different order', () => {
  const first = { ip: '10.0.0.1', port: 80, index: 0 };
  const second = { ip: '10.0.0.2', port: 443, index: 1 };
  const existing = targetRegistrationPlan([first, second]);
  const edited = {
    nodes: existing.nodes.map((node) => node.resourceId === first.ip ? { ...node, name: 'Edited worker', x: 800 } : node),
    edges: existing.edges.map((edge) => ({ ...edge, label: 'Edited membership' }))
  };
  const incoming = targetRegistrationPlan([
    { ...second, index: 0, health: 'unhealthy' }, { ...first, index: 1 }
  ], 'eu-west-1::');

  assert.deepEqual(mergePlanningGraphs(edited, incoming), edited);
});

test('append does not guess when either scan has multiple registrations for the same IP and port', () => {
  const first = { ip: '10.0.0.1', port: 443, index: 0 };
  const oneRegistration = targetRegistrationPlan([first]);
  const twoRegistrations = targetRegistrationPlan([{ ...first, index: 2 }, { ...first, index: 3 }]);

  for (const [existing, incoming] of [[oneRegistration, twoRegistrations], [twoRegistrations, oneRegistration]]) {
    const result = mergePlanningGraphs(existing, incoming);
    assert.equal(result.nodes.filter((node) => node.serviceKey === 'target_ip').length, 3);
    assert.equal(new Set(result.edges.map((edge) => edge.target)).size, 3);
    assert.deepEqual(mergePlanningGraphs(result, incoming), result);
  }
});

test('append keeps a new port registration even when AWS reuses the raw edge ID', () => {
  const first = { ip: '10.0.0.1', port: 80, index: 0 };
  const existing = targetRegistrationPlan([first]);
  const incoming = targetRegistrationPlan([{ ...first, port: 443 }]);
  const result = mergePlanningGraphs(existing, incoming);

  assert.equal(result.nodes.length, 3);
  assert.equal(new Set(result.edges.map((edge) => edge.target)).size, 2);
  assert.deepEqual(mergePlanningGraphs(result, incoming), result);
});

test('append preserves a distinct IP registration and membership when the raw ID is reused in a different zone', () => {
  const first = { ip: '10.0.0.1', port: 443, index: 0, zone: 'eu-west-1a' };
  const second = { ...first, zone: 'eu-west-1b' };
  const original = targetRegistrationPlan([first]);
  const incoming = targetRegistrationPlan([second]);
  const catalog = ['target_group', 'target_ip'];
  const saved = deserializePlanningDocument(serializePlanningDocument({ ...createPlanningDocument(), ...original }, catalog), catalog);
  assert.equal(saved.nodes.find(node => node.serviceKey === 'target_ip').targetAvailabilityZone, first.zone);
  const merged = mergePlanningGraphs(saved, incoming);
  const targets = merged.nodes.filter(node => node.serviceKey === 'target_ip');
  assert.deepEqual(targets.map(node => node.targetAvailabilityZone), [first.zone, second.zone]);
  assert.equal(new Set(targets.map(node => node.id)).size, 2);
  assert.deepEqual(new Set(merged.edges.map(edge => edge.target)), new Set(targets.map(node => node.id)));
  assert.equal(merged.edges.length, 2);
  assert.deepEqual(mergePlanningGraphs(merged, incoming), merged);
});

test('append matches two IP zones after reindexing and keeps legacy imports without a saved zone separate', () => {
  const first = { ip: '10.0.0.1', port: 443, index: 0, zone: 'eu-west-1a' };
  const second = { ...first, index: 1, zone: 'eu-west-1b' };
  const existing = targetRegistrationPlan([first, second]);
  const reordered = targetRegistrationPlan([{ ...second, index: 0 }, { ...first, index: 1 }], 'eu-west-1::');
  assert.deepEqual(mergePlanningGraphs(existing, reordered), existing);
  const legacy = { ...existing, nodes: existing.nodes.map(({ targetAvailabilityZone, ...node }) => node) };
  const recovered = mergePlanningGraphs(legacy, reordered);
  assert.equal(recovered.nodes.filter(node => node.serviceKey === 'target_ip').length, 4);
  assert.equal(recovered.edges.length, 4);
  assert.deepEqual(mergePlanningGraphs(recovered, reordered), recovered);
});

test('append does not infer a reindexed registration without a zone among other registrations for the same IP and port', () => {
  const unknown = { ip: '10.0.0.1', port: 443, index: 0 };
  const known = { ...unknown, index: 1, zone: 'eu-west-1a' };
  const existing = targetRegistrationPlan([unknown, known]);
  const incoming = targetRegistrationPlan([{ ...unknown, index: 3 }, { ...known, index: 0 }]);
  const merged = mergePlanningGraphs(existing, incoming);
  assert.deepEqual(merged.nodes.filter(node => node.serviceKey === 'target_ip').map(node => node.targetAvailabilityZone).sort(), ['', '', 'eu-west-1a']);
  assert.equal(merged.edges.length, 3);
  assert.deepEqual(mergePlanningGraphs(merged, incoming), merged);
});

test('deduplication is scoped to the loaded profile and region', () => {
  const ireland = convertLiveTopologyToPlan(liveGraph, context);
  const sydney = convertLiveTopologyToPlan(liveGraph, { profile: 'production', region: 'ap-southeast-2' });
  const merged = mergePlanningGraphs(ireland, sydney);
  assert.equal(merged.nodes.length, ireland.nodes.length + sydney.nodes.length);
  assert.equal(merged.edges.length, ireland.edges.length + sydney.edges.length);
  assert.equal(new Set(merged.nodes.map((node) => node.id)).size, merged.nodes.length);
  assert.equal(new Set(merged.edges.map((edge) => edge.id)).size, merged.edges.length);
});

test('skips malformed, unsupported, duplicate, and dangling input without throwing', () => {
  const plan = convertLiveTopologyToPlan({
    nodes: [
      null,
      {},
      { data: { id: '', type: 'ec2' } },
      { data: { id: 'bucket-1', type: 's3', label: 'unsupported-live-type' } },
      { data: { id: 'vpc-vpc-1', type: 'vpc', label: 'network' } },
      { data: { id: 'vpc-vpc-1', type: 'vpc', label: 'duplicate' } },
      { data: { id: 'subnet-subnet-1', type: 'subnet', label: '' } }
    ],
    edges: [
      null,
      { data: { id: 'valid', source: 'vpc-vpc-1', target: 'subnet-subnet-1', label: '' } },
      { data: { id: 'dangling', source: 'vpc-vpc-1', target: 'ec2-missing', label: 'hosts' } },
      { data: { source: '', target: 'subnet-subnet-1' } }
    ]
  }, {});

  assert.equal(plan.nodes.length, 2);
  assert.equal(plan.edges.length, 1);
  assert.equal(plan.edges[0].label, 'AWS relationship');
  assert.equal(plan.nodes.find((node) => node.liveResourceType === 'subnet').name, 'subnet-1');
  assert.equal(plan.nodes[0].profile, 'default');
  assert.equal(plan.nodes[0].region, 'unknown');
});

test('multi-region import keeps each resource and relationship in its own region', () => {
  const graph = { nodes: [
    { data: { id: 'us-east-1::vpc-vpc-1', label: 'east', type: 'vpc', region: 'us-east-1' } },
    { data: { id: 'eu-west-1::vpc-vpc-1', label: 'west', type: 'vpc', region: 'eu-west-1' } },
    { data: { id: 'us-east-1::subnet-subnet-1', label: 'subnet', type: 'subnet', region: 'us-east-1' } }
  ], edges: [
    { data: { id: 'us-east-1::edge-1', source: 'us-east-1::vpc-vpc-1', target: 'us-east-1::subnet-subnet-1', label: 'contains' } }
  ] };
  const plan = convertLiveTopologyToPlan(graph, { profile: 'team', region: 'eu-west-1, us-east-1' });
  assert.equal(plan.nodes.length, 3);
  assert.equal(plan.nodes.find((node) => node.liveNodeId === 'us-east-1::vpc-vpc-1').resourceId, 'vpc-1');
  assert.deepEqual(new Set(plan.nodes.map((node) => node.region)), new Set(['eu-west-1', 'us-east-1']));
  assert.equal(plan.edges[0].region, 'us-east-1');
});

test('appending overlapping single- and multi-region scans reuses existing services and edges', () => {
  const single = convertLiveTopologyToPlan(liveGraph, context);
  const regionalId = (id) => `${context.region}::${id}`;
  const multi = convertLiveTopologyToPlan({
    nodes: [...liveGraph.nodes.map(({ data }) => ({ data: { ...data, id: regionalId(data.id) } })),
      { data: { id: 'us-east-1::vpc-vpc-123', label: 'different region' } }],
    edges: liveGraph.edges.map(({ data }) => ({ data: { ...data, id: regionalId(data.id),
      source: regionalId(data.source), target: regionalId(data.target) } }))
  }, { ...context, region: 'eu-west-1, us-east-1' });

  for (const [existing, incoming] of [[single, multi], [multi, single]]) {
    const merged = mergePlanningGraphs(existing, incoming);
    assert.equal(merged.nodes.length, single.nodes.length + 1);
    assert.deepEqual(merged.edges, existing.edges);
    assert.deepEqual(merged.nodes.slice(0, existing.nodes.length), existing.nodes);
  }
});

test('preserves the AWS resource ID for IPv6 targets in imported plans', () => {
  const graph = { nodes: [{ data: {
    id: 'us-east-1::target_ip-arn:aws:elasticloadbalancing:us-east-1:123:targetgroup/web/a-2001:db8::7-80-0',
    label: '2001:db8::7'
  } }], edges: [] };
  const plan = convertLiveTopologyToPlan(graph, { profile: 'team', region: 'eu-west-1, us-east-1' });
  assert.equal(plan.nodes.length, 1);
  assert.equal(plan.nodes[0].resourceId, '2001:db8::7');
  assert.equal(plan.nodes[0].region, 'us-east-1');
});

test('appending keeps separate regional records of a cross-region peering relationship', () => {
  const vpcId = 'us-east-1::vpc-vpc-1';
  const regions = ['us-east-1', 'us-west-1'];
  const graph = {
    nodes: [{ data: { id: vpcId } }, ...regions.map(region => ({ data: { id: `${region}::vpc_peering-pcx-1` } }))],
    edges: regions.map(region => ({ data: {
      id: `${region}::edge-vpc-peering-requester-vpc-1-pcx-1`,
      source: vpcId,
      target: `${region}::vpc_peering-pcx-1`
    } }))
  };
  const imported = convertLiveTopologyToPlan(graph, { ...context, region: regions.join(', ') });
  const appended = mergePlanningGraphs({ nodes: [], edges: [] }, imported);
  assert.equal(appended.edges.length, 2);
  assert.equal(new Set(appended.edges.map(edge => edge.target)).size, 2);
  assert.deepEqual(mergePlanningGraphs(appended, imported), appended);
});

test('long AWS names and composite relationship IDs survive a planning save', () => {
  const longName = 'production-'.repeat(18);
  const graph = {
    nodes: [
      { data: { id: 'ec2-i-app', type: 'ec2', label: longName } },
      { data: { id: 'vpc-vpc-main', type: 'vpc', label: 'Network' } }
    ],
    edges: [1, 2].map(i => ({ data: {
      id: 'edge-' + 'registration-'.repeat(20) + i, source: 'ec2-i-app', target: 'vpc-vpc-main'
    } }))
  };
  const plan = convertLiveTopologyToPlan(graph, context);
  const saved = JSON.parse(serializePlanningDocument({ ...createPlanningDocument(), ...plan }, ['vpc', 'ec2']));
  assert.equal(saved.nodes.find(node => node.serviceKey === 'ec2').originalResourceLabel, longName);
  assert.equal(new Set(saved.edges.map(edge => edge.id)).size, 2);
});

function lambdaRegistrationGraph(regionPrefix = '') {
  const targetGroupArn = 'arn:aws:elasticloadbalancing:eu-west-1:123456789012:targetgroup/'
    + 't'.repeat(32) + '/4abfef2312345678';
  const lambdaArn = 'arn:aws:lambda:eu-west-1:123456789012:function:'
    + 'f'.repeat(64) + ':' + 'a'.repeat(58);
  const source = `${regionPrefix}target_group-${targetGroupArn}`;
  const target = `${regionPrefix}target_lambda-${targetGroupArn}-${lambdaArn}-0-0`;
  const id = `${regionPrefix}edge-target-group-target-${targetGroupArn}-0-${lambdaArn}`;
  return {
    nodes: [
      { data: { id: source, type: 'target_group', label: 'Lambda targets' } },
      { data: { id: target, type: 'target_lambda', label: lambdaArn } }
    ],
    edges: [{ data: { id, source, target, label: 'registered Lambda target' } }]
  };
}

test('appending a scan after a JSON round trip deduplicates a qualified Lambda registration', () => {
  const graph = lambdaRegistrationGraph('eu-west-1::');
  const imported = convertLiveTopologyToPlan(graph, context);
  const catalog = ['target_group', 'target_lambda'];
  const json = serializePlanningDocument({ ...createPlanningDocument(), ...imported }, catalog);
  const restored = deserializePlanningDocument(json, catalog);

  assert.equal(mergePlanningGraphs(restored, imported).edges.length, 1);
  assert.equal(restored.edges[0].sourceEdgeId, graph.edges[0].data.id);
});

test('appending a matching single-region scan repairs a legacy truncated edge identity after a label edit', () => {
  const regionalGraph = lambdaRegistrationGraph('eu-west-1::');
  const existing = convertLiveTopologyToPlan(regionalGraph, context);
  const legacy = { ...existing, edges: existing.edges.map((edge) => ({
    ...edge, sourceEdgeId: edge.sourceEdgeId.slice(0, 320), label: 'My planning note'
  })) };
  const incoming = convertLiveTopologyToPlan(lambdaRegistrationGraph(), context);
  const result = mergePlanningGraphs(legacy, incoming);

  assert.equal(result.edges.length, 1);
  assert.equal(result.edges[0].id, legacy.edges[0].id);
  assert.equal(result.edges[0].sourceEdgeId, regionalGraph.edges[0].data.id);
  assert.equal(result.edges[0].label, 'My planning note');
});

test('appending preserves distinct edges when a legacy prefix matches both', () => {
  const graph = lambdaRegistrationGraph('eu-west-1::');
  const existing = convertLiveTopologyToPlan(graph, context);
  const legacy = { ...existing, edges: existing.edges.map((edge) => ({
    ...edge, sourceEdgeId: edge.sourceEdgeId.slice(0, 320)
  })) };
  const otherEdge = { data: { ...graph.edges[0].data, id: graph.edges[0].data.id.slice(0, -1) + 'b' } };
  const incoming = convertLiveTopologyToPlan({ ...graph, edges: [...graph.edges, otherEdge] }, context);

  assert.deepEqual(new Set(mergePlanningGraphs(legacy, incoming).edges.map((edge) => edge.sourceEdgeId)), new Set([
    legacy.edges[0].sourceEdgeId, graph.edges[0].data.id, otherEdge.data.id
  ]));
});

test('planning from combined filters imports supported matches across inventory pages', () => {
  const instanceIds = Array.from({ length: 51 }, (_, index) => `eu-west-1::ec2-i-web-${index + 1}`);
  const subnetId = 'eu-west-1::subnet-subnet-web';
  const unsupportedId = 'eu-west-1::s3-bucket-web';
  const hiddenIds = ['eu-west-1::vpc-vpc-web', 'us-east-1::ec2-i-web-1', 'eu-west-1::ec2-i-worker'];
  const graph = {
    nodes: [...instanceIds, subnetId, unsupportedId, ...hiddenIds].map((id) => ({ data: { id } })),
    edges: [instanceIds.at(-1), unsupportedId, ...hiddenIds].map((target, index) => ({
      data: { id: `edge-${index}`, source: subnetId, target, label: 'hosts' }
    }))
  };
  const matching = filterLiveTopologyGraph(graph, {
    query: 'WEB', selectedTypes: ['ec2', 'subnet', 's3'], selectedRegions: ['eu-west-1']
  });
  const fullPlan = convertLiveTopologyToPlan(graph, context);
  const filteredPlan = convertLiveTopologyToPlan(matching, context);

  assert.equal(matching.nodes.length, 53);
  assert.equal(matching.edges.length, 2);
  assert.deepEqual(new Set(filteredPlan.nodes.map((node) => node.liveNodeId)), new Set([...instanceIds, subnetId]));
  assert.deepEqual(filteredPlan.edges.map((edge) => [edge.source, edge.target]), [
    [`live:${subnetId}`, `live:${instanceIds.at(-1)}`]
  ]);
  assert.ok(filteredPlan.nodes.every((node) =>
    node.provenance === IMPORTED_FROM_LIVE && node.profile === 'production' && node.region === 'eu-west-1'));
  assert.equal(fullPlan.nodes.length, 55);
  assert.equal(fullPlan.edges.length, 4);
  assert.deepEqual(mergePlanningGraphs(fullPlan, filteredPlan), fullPlan);
});

test('a filter matching only unsupported resources produces no planning nodes or edges', () => {
  const graph = {
    nodes: [...liveGraph.nodes, { data: { id: 's3-bucket-example', type: 's3' } }],
    edges: liveGraph.edges
  };
  const matching = filterLiveTopologyGraph(graph, { query: 'bucket-example' });
  assert.equal(matching.nodes.length, 1);
  assert.deepEqual(convertLiveTopologyToPlan(matching, context), { nodes: [], edges: [] });
  assert.equal(convertLiveTopologyToPlan(graph, context).nodes.length, 5);
});

test('scan-derived plans have useful names for each scope and never collide with saved plans', () => {
  const sample = { origin: 'sample', title: 'Web application' };
  assert.equal(topologyPlanName(sample, 'full'), 'Web application');
  assert.equal(topologyPlanName(sample, 'path'), 'Traced path · Web application');
  assert.equal(topologyPlanName({ ...sample, filtered: true }, 'full'), 'Filtered · Web application');
  const regional = { ...context, regions: ['eu-west-1', 'us-east-1'], loadedAt: '2026-12-25T09:00:00Z' };
  const base = 'production · 2 regions · 2026-12-25';
  assert.equal(topologyPlanName(regional, 'full', [base, base + ' (2)']), base + ' (3)');
  const long = 'a'.repeat(120);
  assert.equal(topologyPlanName({ profile: long }, 'full', [long]), 'a'.repeat(116) + ' (2)');
});
