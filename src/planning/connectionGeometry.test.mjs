import test from 'node:test';
import assert from 'node:assert/strict';
import { connectionOffsets, edgeEndpoints } from './connectionGeometry.mjs';
import { renderPlanningArchitectureSvg } from './canvasExport.mjs';

const a = { id: 'a', x: 0, y: 0, width: 180, height: 84 };
const b = { ...a, id: 'b', x: 300 };
const edges = [
  { id: 'out', source: 'a', target: 'b', label: 'request' },
  { id: 'back', source: 'b', target: 'a', label: 'response' }
];

test('opposite and parallel connections occupy the same distinct lanes in the planner and SVG', () => {
  const offsets = connectionOffsets(edges);
  const out = edgeEndpoints(a, b, offsets.get('out'));
  const back = edgeEndpoints(b, a, offsets.get('back'));
  assert.equal(out.x1, a.width);
  assert.equal(out.x2, b.x);
  assert.equal(back.x2, a.width);
  assert.equal(back.x1, b.x);
  assert.equal(out.y1, 27);
  assert.equal(back.y1, 57);
  assert.ok(out.labelY < out.y1 && back.labelY > back.y1);
  const svg = renderPlanningArchitectureSvg({ nodes: [a, b], edges }, []);
  assert.ok(svg.includes('x1="180" y1="27" x2="300" y2="27"'));
  assert.ok(svg.includes('x1="300" y1="57" x2="180" y2="57"'));
  assert.equal(connectionOffsets([edges[0]]).size, 0);
  const parallel = connectionOffsets([...edges, { ...edges[0], id: 'extra' }]);
  assert.deepEqual([...parallel.values()], [-22, 0, 22]);
});

test('connections meet the actual boundaries of resized cards at any angle', () => {
  function onBorder(node, x, y) {
    const dx = Math.abs(x - node.x - node.width / 2);
    const dy = Math.abs(y - node.y - node.height / 2);
    assert.ok(dx <= node.width / 2 + 1e-7 && dy <= node.height / 2 + 1e-7);
    assert.ok(Math.abs(dx - node.width / 2) < 1e-7 || Math.abs(dy - node.height / 2) < 1e-7);
  }
  for (let angle = 0; angle < 360; angle += 5) {
    const theta = angle * Math.PI / 180;
    const target = { width: 197, height: 105, x: 460 * Math.cos(theta), y: 460 * Math.sin(theta) };
    for (const offset of [-22, 0, 22]) {
      const { x1, y1, x2, y2 } = edgeEndpoints(a, target, offset);
      onBorder(a, x1, y1);
      onBorder(target, x2, y2);
    }
  }
  assert.ok(Object.values(edgeEndpoints(a, a)).every(Number.isFinite));
});
