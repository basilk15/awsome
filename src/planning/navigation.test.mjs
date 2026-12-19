import assert from 'node:assert/strict';
import test from 'node:test';
import { findServicePlacement } from './navigation.mjs';
import { DEFAULT_NODE_HEIGHT, DEFAULT_NODE_WIDTH } from './liveTopology.mjs';

test('finds placed services by name, catalog type and imported resource metadata', async () => {
  const { findPlanningNodes } = await import('./navigation.mjs');
  const nodes = [
    { id: 'one', name: 'Reports database', serviceKey: 'rds', resourceId: 'db-reports', region: 'us-east-1' },
    { id: 'two', name: 'Payments database', serviceKey: 'rds', resourceId: 'db-payments', region: 'us-west-2' },
    { id: 'three', name: 'Reports API', serviceKey: 'lambda' }
  ];
  const catalog = new Map([['rds', { name: 'Amazon RDS' }], ['lambda', { name: 'AWS Lambda' }]]);
  assert.deepEqual(findPlanningNodes(nodes, catalog, '  RDS east-1  ').map((node) => node.id), ['one']);
  assert.deepEqual(findPlanningNodes(nodes, catalog, 'DB-PAYMENTS').map((node) => node.id), ['two']);
  assert.deepEqual(findPlanningNodes(nodes, catalog, 'Reports').map((node) => node.id), ['three', 'one']);
  const targets = ['us-east-1a', 'us-east-1b'].map(targetAvailabilityZone => ({
    id: targetAvailabilityZone, name: '10.0.0.1', serviceKey: 'target_ip', targetAvailabilityZone
  }));
  assert.deepEqual(findPlanningNodes(targets, catalog, '10.0.0.1 east-1b').map(node => node.id), ['us-east-1b']);
});

test('centers the service at the current zoom and bounds pan at the canvas edges', async () => {
  const { panToPlanningNode } = await import('./navigation.mjs');
  const viewport = { width: 800, height: 500 };
  assert.deepEqual(panToPlanningNode({ x: 700, y: 600, width: 200, height: 100 }, 2, viewport), { x: -1200, y: -1050 });
  assert.deepEqual(panToPlanningNode({ x: 10, y: 2900, width: 160, height: 90 }, 1, viewport), { x: 0, y: -2500 });
});

test('reveals a clipped service with a minimal pan and preserves the pan for visible services', async () => {
  const { panToRevealPlanningNode } = await import('./navigation.mjs');
  const node = { x: 330, y: 230, width: 168, height: 84 };
  const viewport = { width: 530, height: 450 };
  const revealed = panToRevealPlanningNode(node, 1.15, { x: 0, y: 0 }, viewport);
  assert(Math.abs(revealed.x + 54.7) < 0.01);
  assert.equal(revealed.y, 0);
  assert.deepEqual(
    panToRevealPlanningNode(node, 1, { x: -40, y: -30 }, viewport),
    { x: -40, y: -30 }
  );
  assert.deepEqual(
    panToRevealPlanningNode({ ...node, x: 0 }, 1, { x: -300, y: 0 }, viewport),
    { x: 0, y: 0 }
  );
});

test('fits a full-width architecture at a narrow viewport without growing small diagrams', async () => {
  const { fitPlanningNodes } = await import('./navigation.mjs');
  const small = { x: 10, y: 10, width: 160, height: 90 };
  const edge = { x: 2840, y: 2900, width: 160, height: 100 };
  const viewport = fitPlanningNodes([small, edge], { width: 300, height: 340 });
  assert(viewport.zoom < 0.1);
  assert(edge.x * viewport.zoom + viewport.pan.x >= 0);
  assert((edge.x + edge.width) * viewport.zoom + viewport.pan.x <= 300);
  assert((edge.y + edge.height) * viewport.zoom + viewport.pan.y <= 340);
  assert.equal(fitPlanningNodes([small], { width: 800, height: 500 }).zoom, 1.15);
  assert.equal(fitPlanningNodes([], { width: 800, height: 500 }), null);
});

test('adds three services and a copy within the current view without moving existing cards', () => {
  const zoom = 1.15;
  const viewport = { width: 534, height: 454 };
  for (const pan of [{ x: 0, y: 0 }, { x: -640, y: -725 }]) {
    const nodes = [];
    for (let index = 0; index < 4; index++) {
      const source = index === 3 ? nodes[2] : undefined;
      const { x, y, pan: nextPan } = findServicePlacement(nodes, viewport, zoom, pan, source);
      assert.deepEqual(nextPan, pan);
      const width = DEFAULT_NODE_WIDTH;
      const height = DEFAULT_NODE_HEIGHT;
      assert.ok(x * zoom + pan.x >= 0 && (x + width) * zoom + pan.x <= viewport.width);
      assert.ok(y * zoom + pan.y >= 0 && (y + height) * zoom + pan.y <= viewport.height);
      assert.ok(nodes.every(node => x >= node.x + node.width || x + width <= node.x
        || y >= node.y + node.height || y + height <= node.y));
      nodes.push(Object.freeze({ x, y, width, height }));
    }
  }
});

test('reveals an adjacent resized copy with a small pan when the source fills the view', () => {
  const source = { x: 18, y: 18, width: 300, height: 100 };
  const viewport = { width: 340, height: 244 };
  const result = findServicePlacement([source], viewport, 1, { x: 0, y: 0 }, source);
  assert.equal(result.x, source.x);
  assert.ok(result.y >= source.y + source.height);
  assert.equal(result.pan.x, 0);
  assert.ok(result.pan.y < 0 && result.pan.y >= -source.y);
  assert.ok(result.y + source.height + result.pan.y <= viewport.height);
});

test('keeps an added or duplicated card clear of the expanded overview after panning', () => {
  const viewport = { left: 289, top: 217, width: 534, height: 454 };
  const overview = { left: 301, top: 499, right: 445, bottom: 659 };
  const zoom = 1.15;
  const pan = { x: 0, y: 0 };
  const nodes = [];
  function place(source) {
    const { x, y, pan: nextPan } = findServicePlacement(nodes, viewport, zoom, pan, source, overview);
    const left = viewport.left + x * zoom + nextPan.x;
    const top = viewport.top + y * zoom + nextPan.y;
    const right = left + DEFAULT_NODE_WIDTH * zoom;
    const bottom = top + DEFAULT_NODE_HEIGHT * zoom;
    assert.ok(left >= viewport.left && top >= viewport.top && right <= viewport.left + viewport.width && bottom <= viewport.top + viewport.height);
    assert.ok(left >= overview.right || right <= overview.left || top >= overview.bottom || bottom <= overview.top);
    nodes.push({ x, y, width: DEFAULT_NODE_WIDTH, height: DEFAULT_NODE_HEIGHT });
    return nextPan;
  }
  for (let i = 0; i < 3; i++) place();
  place(nodes[2]);
  assert.deepEqual(place(), pan);
  place(nodes[4]);
});
