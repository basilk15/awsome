import test from 'node:test';
import assert from 'node:assert/strict';
import { indexTopology, rankRemovals, reviewPlan, simulateRemoval } from './topologyAnalysis.mjs';
import { formatPlanCoverage, formatRemovalRanking, formatRemovalSimulation, INCOMPLETE_INVENTORY_NOTICE } from './topologyReport.mjs';

const context = { profile: 'production', loadedAt: '2026-12-13T13:21:00.000Z' };
const regions = ['us-east-1', 'us-west-2'];

function resource(graphId, name = graphId, id = graphId, region = regions[0]) {
  return { graphId, name, id, region };
}

function fixture(rows, edges, warnings = []) {
  const graph = {
    nodes: rows.map(row => ({ data: { id: row.graphId } })),
    edges: edges.map(([source, target]) => ({ data: { source, target } })),
    warnings
  };
  const index = indexTopology(graph);
  const byId = new Map(rows.map(row => [row.graphId, row]));
  return {
    index,
    report(anchor, removed, scanContext = context, scanRegions = regions) {
      return formatRemovalSimulation({
        context: scanContext, regions: scanRegions, anchor, removed, removal: simulateRemoval(index, anchor, removed),
        byId, incompleteInventory: graph.warnings.length > 0
      });
    }
  };
}

test('ranking includes all candidates, disambiguates matching IDs, and reports partial sample data', () => {
  const chain = Array.from({ length: 29 }, (_, i) => resource('node-' + i, 'App\n' + i, 'shared'));
  const rows = [resource('anchor'), ...chain, resource('island')];
  const { index } = fixture(rows, chain.map((row, i) => [rows[i].graphId, row.graphId]));
  const report = formatRemovalRanking({
    context: { ...context, sample: true, filtered: true }, regions, anchor: 'anchor',
    ranking: rankRemovals(index, 'anchor'), byId: new Map(rows.map(row => [row.graphId, row])), incompleteInventory: true
  });
  assert.ok(report.includes(INCOMPLETE_INVENTORY_NOTICE));
  assert.match(report, /Sample topology\.\nFiltered topology file\./);
  assert.match(report, /Connected resources tested: 29/);
  assert.match(report, /1\. App\\n0\n   Resource ID: shared\n   Region: us-east-1\n   Graph ID: node-0\n   Disconnected resources: 28/);
  assert.match(report, /29\. App\\n28\n.*\n.*\n   Graph ID: node-28\n   Disconnected resources: 0\n$/);
  assert.doesNotMatch(report, /island/);
});

test('exports every newly disconnected resource in simulation order beyond the 25-row display limit', () => {
  const detached = Array.from({ length: 28 }, (_, index) =>
    resource(`workload-${28 - index}`, `Workload ${28 - index}`, `i-${28 - index}`, regions[index % 2]));
  const rows = [resource('anchor'), resource('removed'), resource('retained'), resource('existing island'), ...detached.toReversed()];
  const { report } = fixture(rows, [
    ['removed', 'anchor'], ['anchor', 'retained'], ...detached.map(row => [row.graphId, 'removed'])
  ]);

  const text = report('anchor', 'removed');
  assert.match(text, /^Scan profile: production\nScan regions: us-east-1, us-west-2\nCaptured at: 2026-12-13T13:21:00\.000Z$/m);
  assert.match(text, /^Disconnected resources: 28\nRetained resources: 1$/m);
  assert.deepEqual(text.match(/^\d+\. .*\n   Resource ID: .*\n   Region: .*$/gm), detached.map((row, index) =>
    `${index + 1}. ${row.name}\n   Resource ID: ${row.id}\n   Region: ${row.region}`));
  assert.doesNotMatch(text, /existing island|Resource ID: retained|incomplete inventory/);
});

test('escapes scan text, distinguishes duplicate identities and omits raw details', () => {
  const anchor = resource('anchor', 'Anchor', 'anchor-1');
  const removed = resource('removed\u0000', 'Shared', 'i-\tshared');
  const detached = { ...resource('detached\u202e', 'Café\r\n9. Extra\\name', removed.id), details: 'raw resource details' };
  const { report } = fixture([anchor, removed, detached], [
    [anchor.graphId, removed.graphId], [detached.graphId, removed.graphId]
  ], ['raw AWS warning']);

  const text = report(anchor.graphId, removed.graphId,
    { profile: 'production\nCaptured at: fake', loadedAt: 'captured\u0007at' }, ['east\u2028west', 'west\u2029east']);
  assert.equal(text, `AWSome removal simulation

Scan profile: production\\nCaptured at: fake
Scan regions: east\\u{2028}west, west\\u{2029}east
Captured at: captured\\u{7}at

This simulation follows recorded configuration relationships in either direction.
Traffic, network reachability, and service outages are outside the scope of this simulation.
${INCOMPLETE_INVENTORY_NOTICE}

Anchor resource: Anchor
   Resource ID: anchor-1
   Region: us-east-1

Removed resource: Shared
   Resource ID: i-\\tshared
   Region: us-east-1
   Graph ID: removed\\u{0}

Disconnected resources: 1
Retained resources: 0

1. Café\\r\\n9. Extra\\\\name
   Resource ID: i-\\tshared
   Region: us-east-1
   Graph ID: detached\\u{202e}
`);
});

test('exports the updated selection with zero disconnected resources', () => {
  const { index, report } = fixture(['anchor', 'bridge', 'leaf', 'island'].map(id => resource(id)), [
    ['anchor', 'bridge'], ['bridge', 'leaf']
  ]);

  assert.match(report('anchor', 'bridge'), /^1\. leaf$/m);
  const text = report('anchor', 'leaf');
  assert.match(text, /^Removed resource: leaf$/m);
  assert.match(text, /^Disconnected resources: 0\nRetained resources: 1\n\nNo resources lost their connection to the anchor\.$/m);
  assert.doesNotMatch(text, /^\d+\. |Resource ID: bridge|Resource ID: island/m);
  assert.equal(simulateRemoval(index, 'anchor', ''), null);
  assert.equal(simulateRemoval(index, 'anchor', 'anchor'), null);
  assert.equal(simulateRemoval(index, 'anchor', 'island'), null);
});

test('coverage export includes all groups, every page, linked resources and escaped registration identity', () => {
  const region = regions[0];
  const profile = context.profile;
  const imported = { provenance: 'imported-from-live', profile, region };
  const target = 'target_ip-arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/web/0123456789abcdef-10.0.0.1-443-0';
  const current = { ...resource(target, '10.0.0.1', '10.0.0.1'), type: 'Registered IP Target', targetAvailabilityZone: 'us-east-1b' };
  const missing = { ...imported, id: 'old-zone', name: 'Target\u202e\nold', resourceId: current.id, liveNodeId: target,
    liveResourceType: 'target_ip', targetAvailabilityZone: 'us-east-1a' };
  const legacy = { ...missing, id: 'legacy-zone', name: 'Legacy target', targetAvailabilityZone: undefined };
  const link = { ...imported, id: 'linked', name: 'Linked worker', liveNodeId: 'ec2-linked', liveResourceType: 'ec2' };
  const unavailable = { ...imported, id: 'missing-subnet', name: 'Private subnet', liveNodeId: 'subnet-missing', liveResourceType: 'subnet' };
  const local = { id: 'custom-node', name: '=Cache', serviceKey: 'elasticache' };
  const excluded = { ...missing, id: 'other-profile', profile: 'private-profile', name: 'Excluded resource' };
  const rows = [resource('ec2-linked'), current, ...Array.from({ length: 28 }, (_, i) => resource(`ec2-worker-${i + 1}`))];
  const plan = { id: 'plan-1', name: 'Plan\nwith\\name', updatedAt: '2026-12-13T13:20:00.000Z', nodes: [missing, legacy, link, unavailable, local, excluded] };
  const coverage = reviewPlan(rows, plan, profile, regions, { coverage: [{ region, unavailableTypes: ['subnet'] }] });
  const report = formatPlanCoverage({ context, regions, plan, rows, coverage,
    resourceType: item => item.type || item.liveResourceType || item.serviceKey || 'EC2 Instance', incompleteInventory: true });
  assert.match(report, /^Architecture: Plan\\nwith\\\\name$/m);
  assert.match(report, /^Confirmed scan links: 1 of 30$/m);
  assert.match(report, /^Linked scanned resources: 1$/m);
  assert.match(report, /^Scanned resources without confirmed links: 29$/m);
  assert.match(report, /^Imported resources unseen in this scan: 1$/m);
  assert.match(report, /^Could not verify: 2$/m);
  assert.match(report, /^Locally designed services: 1$/m);
  assert.match(report, /^29\. ec2-worker-28$/m);
  assert.match(report, /^1\. Target\\u\{202e\}\\nold$/m);
  assert.match(report, /^   Availability Zone: us-east-1b$/m);
  assert.match(report, /^   Availability Zone: us-east-1a$/m);
  assert.match(report, /^   Availability Zone: Not saved$/m);
  assert(report.includes('Graph ID: ' + target) && report.includes('Imported graph ID: ' + target));
  assert(report.includes(INCOMPLETE_INVENTORY_NOTICE));
  assert.doesNotMatch(report, /Excluded resource|private-profile/);
  assert.equal(report.match(/^\d+\. /gm).length, 34);
});

test('coverage export remains available when the scan and architecture have empty result groups', () => {
  const plan = { id: 'empty', name: 'Empty', updatedAt: context.loadedAt, nodes: [] };
  const coverage = reviewPlan([], plan, context.profile, regions);
  const report = formatPlanCoverage({ context, regions, plan, rows: [], coverage, resourceType: () => 'Unknown', incompleteInventory: false });
  assert.match(report, /^Confirmed scan links: 0 of 0$/m);
  assert.match(report, /^Linked scanned resources: 0$/m);
  assert.match(report, /^Could not verify: 0$/m);
  assert.doesNotMatch(report, /^\d+\. |incomplete inventory\. Some/m);
});
