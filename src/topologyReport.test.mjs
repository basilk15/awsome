import test from 'node:test';
import assert from 'node:assert/strict';
import { indexTopology, simulateRemoval } from './topologyAnalysis.mjs';
import { formatRemovalSimulation, INCOMPLETE_INVENTORY_NOTICE } from './topologyReport.mjs';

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
