import assert from 'node:assert/strict';
import test from 'node:test';
import { examples, sampleTopology } from './sampleTopology.mjs';
import { parseTopologyFile, serializeTopologyFile } from './topologyFile.mjs';
import { filterLiveTopologyGraph } from './liveTopologyFilter.mjs';

function file(id = 'web') {
  const { graph, context } = sampleTopology(id);
  return JSON.parse(serializeTopologyFile(graph, context, {
    pins: new Set([graph.nodes[0].data.id]), layout: 'grid', showLabels: false, position: () => ({ x: -17.25, y: 275 })
  }));
}

test('every bundled topology round-trips with its pins, layout, labels and sample status', () => {
  for (const example of examples) {
    const source = sampleTopology(example.id);
    const { context, graph } = parseTopologyFile(JSON.stringify(file(example.id)));
    assert.equal(context.origin, 'file');
    assert.equal(context.sample, true);
    assert.equal(context.filtered, false);
    assert.equal(context.showLabels, false);
    assert.equal(context.layout, 'grid');
    assert.deepEqual(context.pins, [source.graph.nodes[0].data.id]);
    assert.deepEqual(graph.nodes[0].position, { x: -17.25, y: 275 });
    assert.deepEqual(graph.nodes.map(n => n.data), source.graph.nodes.map(n => n.data));
    assert.deepEqual(graph.edges, source.graph.edges);
  }
});

test('filtered export omits hidden resources, warnings and pins and never claims complete coverage', () => {
  const { graph, context } = sampleTopology();
  graph.warnings = ['Failure in secret scope'];
  graph.coverage = [{ region: 'us-east-1' }];
  const subset = filterLiveTopologyGraph(graph, { selectedTypes: ['ec2'] });
  const saved = serializeTopologyFile(subset, context, {
    filtered: true, position: () => ({ x: 0, y: -20 }), pins: new Set(graph.nodes.map(n => n.data.id))
  });
  assert.doesNotMatch(saved, /Production VPC|sample-network|secret scope/);
  const loaded = parseTopologyFile(saved);
  assert.equal(loaded.context.pins.length, 2);
  assert.equal(loaded.graph.nodes.length, 2);
  assert.deepEqual(loaded.graph.edges, []);
  assert.equal(loaded.context.filtered, true);
  assert.equal(loaded.graph.warnings.length, 1);
  assert.deepEqual(loaded.graph.coverage, []);
  const again = serializeTopologyFile(loaded.graph, loaded.context, { position: () => ({ x: 0, y: 0 }) });
  assert.equal(parseTopologyFile(again).context.filtered, true);
});

test('native v1 snapshot files open offline with region fallback and explicit coverage', () => {
  const source = file();
  delete source.schema;
  source.id = 'example';
  source.region = 'us-east-1';
  source.capturedAt = String(source.capturedAt);
  delete source.graph.regions;
  delete source.graph.nodes[0].data.region;
  source.graph.coverage = [{ region: 'us-east-1', failed: true }];
  const { context, graph } = parseTopologyFile(JSON.stringify(source));
  assert.equal(context.origin, 'file');
  assert.deepEqual(context.pins, []);
  assert.equal(graph.nodes[0].data.region, 'us-east-1');
  assert.equal(graph.nodes[0].position, undefined);
  assert.equal(graph.coverage[0].failed, true);
});

test('reject malformed or inconsistent files before replacing the active graph', () => {
  assert.throws(() => parseTopologyFile('not JSON'), /valid JSON/);
  assert.throws(() => parseTopologyFile('null'), /Choose an awsome/);
  for (const change of [
    f => f.schema = 'another/application', f => f.version = 2, f => f.capturedAt = null,
    f => f.graph.nodes.push(f.graph.nodes[0]), f => f.graph.edges[0].data.target = 'missing',
    f => f.graph.nodes[0].position.x = 1e15, f => f.graph.nodes[0].data.type = 'constructor',
    f => f.graph.edges[0].data.id = f.graph.nodes[0].data.id, f => f.graph.regions = [],
    f => f.graph.nodes[0].data.details = [1, 2], f => f.graph.nodes[0].data.region = 'unexpected',
    f => f.graph.coverage = [{ region: 'wrong' }], f => f.graph.warnings = 'oops'
  ]) {
    const source = file();
    change(source);
    assert.throws(() => parseTopologyFile(JSON.stringify(source)));
  }
});

test('unrecognized rendering options never reach the graph renderer', () => {
  const source = file();
  const node = source.graph.nodes[0];
  node.data.icon = 'unexpected';
  node.style = { image: 'unexpected' };
  node.data.parent = 'unexpected';
  node.position.extra = 'unexpected';
  source.view.layout = 'unexpected';
  source.view.pins.push('unknown');
  const loaded = parseTopologyFile(JSON.stringify(source));
  assert.equal(loaded.context.layout, 'reset');
  assert.equal(loaded.context.pins.length, 1);
  assert.doesNotMatch(JSON.stringify(loaded), /unexpected/);
});
