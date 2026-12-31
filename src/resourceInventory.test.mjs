import assert from 'node:assert/strict';
import test from 'node:test';
import * as inventory from './resourceInventory.mjs';

test('projects filtered nodes into inventory rows with distinct regional graph keys', () => {
  const nodes = [
    { data: { id: 'us-east-1::vpc-vpc-1', label: 'Core network' } },
    { data: { id: 'us-west-2::vpc-vpc-1', type: 'vpc', region: 'us-west-2' } },
    { data: { id: 'us-east-1::target_ip-2001:db8::42-443-0', label: '2001:db8::42' } }
  ];
  assert.deepEqual(inventory.resourceInventoryRows(nodes, { profile: 'team' }, { vpc: { heading: 'VPC', fallbackColor: '#123456' } }), [
    { graphId: 'us-east-1::vpc-vpc-1', name: 'Core network', id: 'vpc-1', type: 'VPC', region: 'us-east-1', profile: 'team', color: '#123456' },
    { graphId: 'us-west-2::vpc-vpc-1', name: 'vpc-1', id: 'vpc-1', type: 'VPC', region: 'us-west-2', profile: 'team', color: '#123456' },
    { graphId: 'us-east-1::target_ip-2001:db8::42-443-0', name: '2001:db8::42', id: '2001:db8::42', type: 'target_ip', region: 'us-east-1', profile: 'team', color: undefined, targetAvailabilityZone: '' }
  ]);
});
import { inventoryResourceId, resourceInventoryCsv } from './resourceInventory.mjs';

test('inventory CSV quotes multiline fields and neutralizes spreadsheet formulas', () => {
  const csv = resourceInventoryCsv([{ name: 'job, "blue"\nworker', id: 'i-42', type: 'EC2', region: 'eu-west-1', profile: ' =SUM(A1)' }]);
  assert.equal(csv, '"Name","Resource ID","Type","Region","Profile"\r\n"job, ""blue""\nworker","i-42","EC2","eu-west-1","\' =SUM(A1)"\r\n');
});

test('exports the AWS target ID for an IPv6 load balancer registration', () => {
  const label = '2001:db8::42';
  const localId = `target_ip-arn:aws:elasticloadbalancing:us-east-1:123:targetgroup/web/one-${label}-443-0`;
  assert.equal(inventoryResourceId({ label }, localId, 'target_ip'), label);
});

test('relationship export keeps regional IDs, quotes unsafe names and skips missing endpoints', () => {
  const nodes = ['eu-west-1', 'us-east-1'].map(region => ({ data: { id: region + '::ec2-i-1', label: '=Name' } }));
  const edges = [nodes[1].data.id, 'missing'].map(target => ({ data: { source: nodes[0].data.id, target } }));
  const rows = inventory.resourceInventoryRows(nodes, { profile: 'work' }, {});
  const csv = inventory.relationshipCsv(rows, edges, () => 'routes to "primary"');
  assert.equal(csv.split('\r\n').length, 3);
  assert.match(csv, /"'=Name","i-1","eu-west-1","routes to ""primary"""/);
  assert.match(csv, /"eu-west-1::ec2-i-1","us-east-1::ec2-i-1"/);
  assert.deepEqual([...inventory.connectionCounts({ nodes, edges }).values()], [1, 1]);
});

test('inspection history supports branching, repeated clicks and a bounded lifetime', () => {
  let history = { ids: [], index: -1 };
  for (let i = 0; i < 45; i++) history = inventory.visitResource(history, 'item-' + i);
  assert.equal(history.index, 39);
  assert.equal(history.ids[0], 'item-5');
  assert.equal(inventory.visitResource(history, 'item-44'), history);
  history = inventory.visitResource({ ...history, index: 0 }, 'other');
  assert.deepEqual(history, { ids: ['item-5', 'other'], index: 1 });
});

test('resource report includes both directions without leaking artwork or unrelated properties', () => {
  const nodes = ['ec2-a', 'sg-b', 'vpc-c'].map((id, i) => ({ data: {
    id, label: 'Service ' + i, details: { property: 'private-' + i }, icon: 'embedded-artwork'
  }}));
  const edges = [['ec2-a', 'sg-b'], ['vpc-c', 'ec2-a'], ['sg-b', 'vpc-c'], ['ec2-a', 'missing']]
    .map(([source, target], i) => ({ data: { source, target, id: 'link-' + i } }));
  const report = inventory.resourceReport(nodes[0].data, { profile: 'demo', regions: ['us-east-1'] },
    { nodes, edges, warnings: ['partial'] }, edge => edge.data.id);
  assert.equal(report.resource.resourceId, 'a');
  assert.equal(report.resource.region, 'us-east-1');
  assert.equal(report.resource.details.property, 'private-0');
  assert.equal(report.warningCount, 1);
  assert.deepEqual(report.connections.map(link => link.direction), ['outgoing', 'incoming']);
  assert.equal(report.connections[1].resource.resourceId, 'c');
  assert.doesNotMatch(JSON.stringify(report), /embedded-artwork|private-1|private-2/);
});
