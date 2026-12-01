import assert from 'node:assert/strict';
import test from 'node:test';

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
