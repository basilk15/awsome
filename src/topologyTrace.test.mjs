import test from 'node:test';
import assert from 'node:assert/strict';
import { indexTopology, tracePath } from './topologyAnalysis.mjs';
import { formatTopologyTrace } from './topologyTrace.mjs';

const regions = ['us-east-1', 'us-west-2'];
const context = { profile: 'production', loadedAt: '2026-12-10T21:37:22.114Z', origin: 'saved' };
const rows = [
  { graphId: 'secondary', name: 'Shared service', id: 'i-123', region: 'us-west-2' },
  { graphId: 'unrelated', name: 'Unrelated service', id: 'i-456', region: 'us-east-1' },
  { graphId: 'registration', name: 'Shared service', id: 'i-123', region: 'us-east-1' },
  { graphId: 'primary', name: 'Shared service', id: 'i-123', region: 'us-east-1', details: 'private resource details' }
];
const byId = new Map(rows.map(row => [row.graphId, row]));
const graph = {
  nodes: rows.map(row => ({ data: { id: row.graphId } })),
  edges: [
    { data: { source: 'primary', target: 'registration', label: 'raw label', fullLabel: 'Registers target on port 443' } },
    { data: { source: 'secondary', target: 'registration', label: 'raw label', fullLabel: 'Uses the shared target registration' } }
  ],
  warnings: ['private warning details']
};
const index = indexTopology(graph);
const edgeLabel = edge => edge;

test('exports the displayed order, full relationship captions and distinct resource identities', () => {
  const report = formatTopologyTrace({
    context, regions, directed: false, start: 'primary', path: tracePath(index, 'primary', 'secondary', false),
    byId, edgeLabel, incompleteInventory: graph.warnings.length > 0
  });

  assert.equal(report, `AWSome topology trace

Scan profile: production
Scan regions: us-east-1, us-west-2
Captured at: 2026-12-10T21:37:22.114Z
Search direction: Either direction

This trace describes recorded configuration relationships. It does not verify network reachability.
This scan has incomplete inventory. Some resources and connections may be missing.

Arrows show the recorded edge direction relative to the listed order.

1. Shared service
   Resource ID: i-123
   Region: us-east-1
   Graph ID: primary

2. Shared service
   Incoming relationship: → Registers target on port 443
   Resource ID: i-123
   Region: us-east-1
   Graph ID: registration

3. Shared service
   Incoming relationship: ← Uses the shared target registration
   Resource ID: i-123
   Region: us-west-2
`);
});

test('identifies a directed trace and omits the warning for complete inventory', () => {
  const report = formatTopologyTrace({
    context, regions, directed: true, start: 'primary', path: tracePath(index, 'primary', 'registration', true),
    byId, edgeLabel, incompleteInventory: false
  });

  assert.match(report, /^Search direction: Follow edge direction only$/m);
  assert.match(report, /^   Incoming relationship: → Registers target on port 443$/m);
  assert.doesNotMatch(report, /incomplete inventory|←|^3\. /m);
});

test('alternate traces distinguish excluded resources from steps and escape their identities', () => {
  const inventory = new Map(byId);
  inventory.set('unrelated', { ...byId.get('unrelated'), name: 'Worker\n2. Fake' });
  const exclusions = ['primary', 'unrelated'];
  const report = formatTopologyTrace({
    context, regions, directed: true, start: 'secondary', path: tracePath(index, 'secondary', 'registration', true, exclusions),
    byId: inventory, edgeLabel, exclusions, incompleteInventory: true
  });
  assert.ok(report.includes('Resources excluded from this trace: 2\nExcluded: Shared service\n   Resource ID: i-123\n   Region: us-east-1\n   Graph ID: primary\nExcluded: Worker\\n2. Fake'));
  assert.match(report, /incomplete inventory/);
  assert.match(report, /2\. Shared service\n   Incoming relationship: → Uses the shared target registration/);
  assert.doesNotMatch(report, /private resource details|^2\. Fake/m);
});

test('escapes structural characters in scan metadata, identities and relationship labels', () => {
  const path = tracePath(index, 'primary', 'registration', true);
  const inventory = new Map(byId);
  inventory.set('primary', { ...byId.get('primary'), name: 'Café\r\n9. Extra', id: 'i-\t1', region: 'east\u2029west' });
  const report = formatTopologyTrace({
    context: { ...context, profile: 'production\nCaptured at: fake' }, regions: ['east\u2028west'],
    directed: true, start: 'primary', path, byId: inventory,
    edgeLabel: () => ({ data: { fullLabel: 'Uses\u0000 proxy\u202e\\n' } }), incompleteInventory: false
  });

  assert.ok(report.includes('Scan profile: production\\nCaptured at: fake\n'));
  assert.ok(report.includes('Scan regions: east\\u{2028}west\n'));
  assert.ok(report.includes('1. Café\\r\\n9. Extra\n   Resource ID: i-\\t1\n   Region: east\\u{2029}west\n'));
  assert.ok(report.includes('Incoming relationship: → Uses\\u{0} proxy\\u{202e}\\\\n\n'));
});
