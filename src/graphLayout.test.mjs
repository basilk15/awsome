import assert from 'node:assert/strict';
import test from 'node:test';
import { arrangeGraph } from './graphLayout.mjs';
import { examples, sampleTopology } from './sampleTopology.mjs';
import { convertLiveTopologyToPlan } from './planning/liveTopology.mjs';
import { indexTopology, tracePath } from './topologyAnalysis.mjs';

const nodes = [...'abcdef'].map((id, i) => ({ id, width: 110 + i * 16, height: 80 + i * 4, x: 12, y: 50 }));
const edges = ['ab', 'bc', 'bd', 'ed', 'ef'].map(([source, target]) => ({ source, target }));

function checkLayout(result, limit) {
  for (const a of result) {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.width <= limit && a.y + a.height <= limit);
    for (const b of result) {
      if (a === b) continue;
      assert.ok(a.x + a.width <= b.x || a.y + a.height <= b.y ||
        b.x + b.width <= a.x || b.y + b.height <= a.y);
    }
  }
}

for (const layout of ['vertical', 'horizontal', 'grid']) {
  test(layout + ' layout is stable with variable sizes, disconnected nodes and cycles', () => {
    const original = structuredClone(nodes);
    const result = arrangeGraph(nodes, edges, layout, 3000);
    checkLayout(result, 3000);
    assert.deepEqual(result.map(n => n.id), nodes.map(n => n.id));
    if (layout !== 'grid') {
      const axis = layout === 'horizontal' ? 'x' : 'y';
      for (const { source, target } of edges) {
        assert.ok(result.find(n => n.id === source)[axis] < result.find(n => n.id === target)[axis]);
      }
    }
    const cyclic = edges.concat({ source: 'c', target: 'a' }, { source: 'd', target: 'e' },
      { source: 'b', target: 'b' }, { source: 'd', target: 'g' });
    const again = arrangeGraph(nodes, cyclic, layout, 3000);
    checkLayout(again, 3000);
    assert.deepEqual(arrangeGraph(again, cyclic, layout, 3000), again);
    assert.deepEqual(original, nodes);
  });
}

test('layout falls back to a grid or declines an impossible fit', () => {
  const many = Array.from({ length: 90 }, (_, id) => ({ id, width: 168, height: 84 }));
  checkLayout(arrangeGraph(many, [], 'vertical', 3000), 3000);
  assert.equal(arrangeGraph(many, [], 'horizontal', 430), null);
  assert.deepEqual(arrangeGraph([], [], 'grid'), []);
});

test('each sample opens independently and all nodes and links survive planner import', () => {
  const profiles = new Set();
  for (const { id } of examples) {
    const { graph, context } = sampleTopology(id);
    profiles.add(context.profile);
    const plan = convertLiveTopologyToPlan(graph, context);
    assert.equal(plan.nodes.length, graph.nodes.length);
    assert.equal(plan.edges.length, graph.edges.length);
    assert.deepEqual(new Set(plan.nodes.map(n => n.region)), new Set(context.regions));
    assert.equal(new Set(graph.edges.map(e => e.data.id)).size, graph.edges.length);
    const index = indexTopology(graph);
    const path = tracePath(index, graph.nodes[0].data.id, graph.nodes.at(-1).data.id, true);
    if (id === 'regional') assert.equal(path, null);
    else assert.ok(path.length > 1);
    graph.nodes[0].data.details.test = 1;
    assert.equal(sampleTopology(id).graph.nodes[0].data.details.test, undefined);
  }
  assert.equal(profiles.size, examples.length);
});
