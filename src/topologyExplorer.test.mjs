import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleTopology } from './sampleTopology.mjs';
import { neighborhoodIds } from './topologyAnalysis.mjs';
import { filterLiveTopologyGraph } from './liveTopologyFilter.mjs';
import { convertLiveTopologyToPlan } from './planning/liveTopology.mjs';
import { resourceInventoryRows } from './resourceInventory.mjs';
import { pngDimensions } from './topologyPng.mjs';

test('sample is a self-contained graph with distinct provenance in inventory and planner', () => {
  const { graph, context } = sampleTopology();
  const ids = new Set(graph.nodes.map(n => n.data.id));
  assert.equal(ids.size, graph.nodes.length);
  assert.equal(context.origin, 'sample');
  for (const { data: { source, target } } of graph.edges) {
    assert.ok(ids.has(source) && ids.has(target));
  }
  const plan = convertLiveTopologyToPlan(graph, context);
  assert.equal(plan.nodes.length, ids.size);
  assert.equal(plan.edges.length, graph.edges.length);
  const inventory = resourceInventoryRows(graph.nodes, context, {});
  for (const item of [...plan.nodes, ...inventory]) assert.equal(item.profile, 'awsome-sample');
});

test('focus follows incoming and outgoing links up to the requested distance', () => {
  const graph = {
    nodes: [...'abcdef'].map(id => ({ data: { id } })),
    edges: ['ab', 'bc', 'cd', 'db', 'de', 'dg'].map(([source, target]) => ({ data: { source, target } }))
  };
  assert.deepEqual(neighborhoodIds(graph, 'a', 1), new Set(['a', 'b']));
  assert.deepEqual(neighborhoodIds(graph, 'a', 2), new Set(['a', 'b', 'c', 'd']));
  assert.deepEqual(neighborhoodIds(graph, 'd', 1), new Set(['b', 'c', 'd', 'e']));
  assert.deepEqual(neighborhoodIds(graph, 'f', 2), new Set(['f']));
  assert.deepEqual(neighborhoodIds(graph, 'missing', 1), new Set());
});

test('pinning uses exact graph IDs across regions and never keeps dangling links', () => {
  const nodes = ['us-east-1::ec2-app', 'us-west-2::ec2-app', 'us-west-2::sg-app']
    .map(id => ({ data: { id, label: 'App' } }));
  const graph = { nodes, edges: [{ data: { source: nodes[1].data.id, target: nodes[2].data.id } }] };
  const includedIds = new Set(nodes.slice(1).map(node => node.data.id));
  assert.deepEqual(filterLiveTopologyGraph(graph, { includedIds }), { nodes: nodes.slice(1), edges: graph.edges });
  assert.deepEqual(filterLiveTopologyGraph(graph, { includedIds, selectedTypes: ['ec2'], query: 'app' }),
    { nodes: [nodes[1]], edges: [] });
  assert.deepEqual(filterLiveTopologyGraph(graph, { includedIds: new Set() }), { nodes: [], edges: [] });
});

test('inventory and planner agree on a focused graph after search', () => {
  const { graph, context } = sampleTopology();
  const includedIds = neighborhoodIds(graph, 'ec2-sample-api', 1);
  const filtered = filterLiveTopologyGraph(graph, { includedIds, query: 'app' });
  const inventory = resourceInventoryRows(filtered.nodes, context, {});
  const plan = convertLiveTopologyToPlan(filtered, context);
  assert.equal(inventory.length, 2);
  assert.deepEqual(new Set(plan.nodes.map(node => node.liveNodeId)), new Set(inventory.map(row => row.graphId)));
  assert.equal(plan.edges.length, 0);
  assert.equal(graph.edges.length, 11);
});

test('PNG export caps resolution for both large and extreme-aspect-ratio graphs', () => {
  assert.deepEqual(pngDimensions({ w: 240, h: 100 }), { maxWidth: 720, maxHeight: 300 });
  assert.deepEqual(pngDimensions({ w: 16000, h: 8000 }), { maxWidth: 4096, maxHeight: 2048 });
  assert.deepEqual(pngDimensions({ w: 1, h: 100000 }), { maxWidth: 1, maxHeight: 4096 });
});
