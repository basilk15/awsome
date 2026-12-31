import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterLiveTopologyGraph,
  getLiveTopologyNodeType,
  matchesLiveTopologyNode,
  normaliseLiveTopologyTypes
} from './liveTopologyFilter.mjs';

const graph = {
  snapshot: 'example',
  nodes: [
    { data: { id: 'vpc-vpc-123', label: 'Production Network', type: 'vpc', details: { cidr: '10.0.0.0/16' } } },
    { data: { id: 'ec2-i-web', label: 'Web Server', type: 'ec2', details: { availabilityZone: 'AP-SOUTHEAST-2A', public: true } } },
    { data: { id: 'rds-orders', label: 'Orders DB', type: 'rds', details: { engine: 'postgres', port: 5432 } } },
    { data: { id: 'sg-web', label: 'Web traffic', details: { description: 'HTTPS ingress' } } }
  ],
  edges: [
    { data: { id: 'vpc-web', source: 'vpc-vpc-123', target: 'ec2-i-web', label: 'contains' } },
    { data: { id: 'web-db', source: 'ec2-i-web', target: 'rds-orders', label: 'connects' } },
    { data: { id: 'web-sg', source: 'ec2-i-web', target: 'sg-web', label: 'secured-by' } },
    { data: { id: 'dangling', source: 'ec2-i-web', target: 'missing', label: 'invalid' } }
  ]
};

test('searches labels, ids, types, and detail names and values case-insensitively', () => {
  assert.equal(matchesLiveTopologyNode(graph.nodes[1], { query: 'web server' }), true);
  assert.equal(matchesLiveTopologyNode(graph.nodes[1], { query: 'I-WEB' }), true);
  assert.equal(matchesLiveTopologyNode(graph.nodes[2], { query: 'RDS' }), true);
  assert.equal(matchesLiveTopologyNode(graph.nodes[1], { query: 'availabilityzone' }), true);
  assert.equal(matchesLiveTopologyNode(graph.nodes[2], { query: 'POSTGRES' }), true);
  assert.equal(matchesLiveTopologyNode(graph.nodes[0], { query: 'postgres' }), false);
});

test('filters by selected resource types and falls back to the AWS id prefix', () => {
  assert.deepEqual(normaliseLiveTopologyTypes([' EC2 ', 'rDs', '', null]), new Set(['ec2', 'rds']));
  assert.equal(getLiveTopologyNodeType(graph.nodes[3]), 'sg');
  assert.equal(getLiveTopologyNodeType({ data: { id: 'us-east-1::sg-web' } }), 'sg');
  assert.equal(matchesLiveTopologyNode(graph.nodes[3], { selectedTypes: new Set(['SG']) }), true);
  assert.equal(matchesLiveTopologyNode(graph.nodes[3], { selectedTypes: ['ec2'] }), false);
});

test('returns matching nodes and only edges with both retained endpoints', () => {
  const filtered = filterLiveTopologyGraph(graph, { selectedTypes: ['ec2', 'sg'] });

  assert.equal(filtered.snapshot, 'example');
  assert.deepEqual(filtered.nodes.map((node) => node.data.id), ['ec2-i-web', 'sg-web']);
  assert.deepEqual(filtered.edges.map((edge) => edge.data.id), ['web-sg']);
  assert.equal(filtered.nodes[0], graph.nodes[1]);
  assert.equal(filtered.edges[0], graph.edges[2]);
});

test('returns a safe empty graph for malformed input and ignores malformed entries', () => {
  assert.deepEqual(filterLiveTopologyGraph(null, { query: 'anything' }), { nodes: [], edges: [] });

  const filtered = filterLiveTopologyGraph({
    nodes: [null, {}, { data: { id: '', label: 'no identity' } }, graph.nodes[1]],
    edges: [null, {}, { data: { source: 'ec2-i-web', target: '' } }, graph.edges[0]]
  }, { query: 'web' });
  assert.deepEqual(filtered.nodes, [graph.nodes[1]]);
  assert.deepEqual(filtered.edges, []);
});

test('filters a combined topology by region', () => {
  const combined = { nodes: [
    { data: { id: 'us-east-1::vpc-1', type: 'vpc', region: 'us-east-1' } },
    { data: { id: 'eu-west-1::vpc-1', type: 'vpc', region: 'eu-west-1' } }
  ], edges: [] };
  assert.deepEqual(filterLiveTopologyGraph(combined, { selectedRegions: ['eu-west-1'] }).nodes.map((node) => node.data.region), ['eu-west-1']);
});

test('finds the region, type, and explicit resource ID on a namespaced target', () => {
  const target = { data: { id: 'us-east-1::target_ip-group-2001:db8::7-80-0', resourceId: '2001:db8::9' } };
  assert.equal(matchesLiveTopologyNode(target, {
    selectedTypes: ['target_ip'], selectedRegions: ['us-east-1'], query: '2001:db8::9'
  }), true);
});

test('search combines words across fields, display names and properties in any order', () => {
  const services = { ec2: { heading: 'EC2 Instance' } };
  assert.ok(matchesLiveTopologyNode(graph.nodes[1], { query: 'southeast   WEB instance', services }));
  assert.equal(matchesLiveTopologyNode(graph.nodes[1], { query: 'instance postgres', services }), false);
});

test('trace scope restricts parallel edges as well as nodes', () => {
  const subset = { ...graph, edges: graph.edges.concat({ data: { ...graph.edges[0].data, id: 'other' } }) };
  const matches = filterLiveTopologyGraph(subset, {
    includedIds: new Set(['vpc-vpc-123', 'ec2-i-web']), edgeIds: new Set(['other'])
  });
  assert.deepEqual(matches.edges.map(edge => edge.data.id), ['other']);
});

test('field searches, negation and quoted phrases can be combined', () => {
  const names = query => filterLiveTopologyGraph(graph, { query }).nodes.map(n => n.data.label);
  assert.deepEqual(names('name:"Web Server" type:ec2 -detail:postgres'), ['Web Server']);
  assert.deepEqual(names('id:web -type:sg'), ['Web Server']);
  assert.deepEqual(names('web -server'), ['Web traffic']);
  assert.deepEqual(names('detail:"HTTPS ingress"'), ['Web traffic']);
  assert.deepEqual(names('name:web type:ec'), []);
  assert.deepEqual(names('name:"web ser'), ['Web Server']);
  assert.deepEqual(names('"-web"'), ['Web Server', 'Web traffic']);
  assert.ok(matchesLiveTopologyNode(graph.nodes[3], { query: 'type:"Security Group"', services: { sg: { heading: 'Security Group' } } }));
});

test('link counts use the full graph, ignore dangling edges and support range searches', () => {
  const names = query => filterLiveTopologyGraph(graph, { query }).nodes.map(n => n.data.label);
  assert.deepEqual(names('links:>=2 -links:>3'), ['Web Server']);
  assert.deepEqual(names('links:<=1 type:rds'), ['Orders DB']);
  assert.equal(names('links:<2').length, 3);
  assert.equal(names('links:1').length, 3);
  assert.equal(names('links:4').length, 0);
  assert.equal(names('links:bad').length, 0);
  assert.equal(filterLiveTopologyGraph({ ...graph, edges: [] }, { query: 'links:0' }).nodes.length, 4);
});

test('region defaults support older one-region scans and ordinary IPv6 addresses stay literal', () => {
  const regional = { ...graph, regions: ['us-west-2'] };
  assert.equal(filterLiveTopologyGraph(regional, { query: 'region:west' }).nodes.length, 4);
  assert.equal(filterLiveTopologyGraph(graph, { defaultRegion: 'us-west-2', selectedRegions: ['us-west-2'] }).nodes.length, 4);
  assert.ok(matchesLiveTopologyNode({ id: 'vpc-1', details: { arn: 'arn:aws:ec2:eu-west-1', ip: '2001:db8::1' } },
    { query: 'arn:aws:ec2:eu-west-1 2001:db8::1' }));
});
