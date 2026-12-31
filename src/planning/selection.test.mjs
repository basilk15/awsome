import assert from 'node:assert/strict';
import test from 'node:test';
import { boundsOf, boxSelection, copySelection, pasteSelection, rowOrColumn, selectionSnapshot, translateSelection, translation } from './selection.mjs';
import { isSourceLinkedPlanningNode } from '../planningDocument.mjs';

const nodes = ['a', 'b', 'c'].map((id, i) => ({
  id, name: 'Service ' + id, serviceKey: 'lambda', width: 180, height: 84, x: 30 + 210 * i, y: 54 + 120 * i,
  terraformAddress: 'aws_lambda_function.' + id, provenance: 'terraform', note: 'Design decision'
}));
const ids = new Set(['a', 'b']);
const edges = ['ab', 'bc'].map(([source, target]) => ({ id: source, source, target, label: 'Calls', provenance: 'imported' }));

test('movement clamps a selection as a unit and snaps relative to the grabbed service', () => {
  const bounds = boundsOf(nodes.slice(0, 2));
  const change = translation(bounds, -200, 5000);
  const moved = translateSelection(nodes, ids, change);
  assert.equal(moved[0].x, 0);
  assert.equal(moved[1].y + moved[1].height, 3000);
  assert.equal(moved[1].x - moved[0].x, 210);
  assert.equal(moved[1].y - moved[0].y, 120);
  assert.equal(moved[2], nodes[2]);
  assert.deepEqual(translation(bounds, 25, -3, nodes[0]), { dx: 30, dy: 6 });
});

test('row and column tools respect sizes, order and the finite canvas', () => {
  const row = rowOrColumn(nodes, ids, true);
  assert.equal(row[1].y, row[0].y);
  assert.equal(row[1].x, row[0].x + row[0].width + 24);
  const column = rowOrColumn(nodes, ids, false);
  assert.equal(column[1].x, column[0].x);
  assert.equal(column[1].y, column[0].y + column[0].height + 24);
  assert.equal(row[2], nodes[2]);
  assert.equal(rowOrColumn(nodes.map(n => ({ ...n, width: 2000 })), ids, true), null);
});

test('duplicate copies only internal links and notes, dropping imported identities', () => {
  let seq = 0;
  const { copies, links } = copySelection(nodes, edges, ids, () => 'copy' + seq++);
  assert.equal(copies.length, 2);
  assert.ok(copies.every(copy => !isSourceLinkedPlanningNode(copy)));
  assert.equal(copies[1].x - copies[0].x, 210);
  assert.equal(copies[1].note, 'Design decision');
  assert.deepEqual(links, [{ id: 'copy2', source: 'copy0', target: 'copy1', label: 'Calls' }]);
  assert.ok(copySelection([{ ...nodes[0], x: 0, y: 0, width: 3000, height: 3000 }], [], ids).error);
});

test('a selection box uses the current zoom and pan and counts partial overlaps', () => {
  const pan = { x: -10, y: -20 };
  assert.deepEqual(boxSelection(nodes, { left: 15, top: 8, width: 120, height: 72 }, .5, pan), ids);
  assert.deepEqual(boxSelection(nodes, { left: 95, top: 12, width: 10, height: 32 }, .5, pan), new Set());
});

test('pasting across architectures keeps the design and drops all source identities', () => {
  const original = nodes.map(n => ({ ...n, profile: 'private-profile', liveNodeId: 'private-node' }));
  const group = selectionSnapshot(original, edges, ids);
  original[0].note = 'Changed after copying';
  assert.doesNotMatch(JSON.stringify(group), /private|terraform|provenance|imported/);
  let seq = 0;
  const makeId = () => 'pasted-' + ++seq;
  const first = pasteSelection([], [], group, makeId);
  assert.deepEqual(first.copies.map(n => n.name), ['Service a', 'Service b']);
  assert.equal(first.copies[0].note, 'Design decision');
  assert.equal(first.copies[1].x, nodes[1].x);
  assert.deepEqual(first.links, [{ id: 'pasted-3', source: 'pasted-1', target: 'pasted-2', label: 'Calls' }]);
  const second = pasteSelection(first.copies, first.links, group, makeId);
  assert.equal(second.links[0].target, 'pasted-5');
  assert.ok(boundsOf(second.copies).left > boundsOf(first.copies).right);
  assert.equal(second.copies[1].y - second.copies[0].y, 120);
});

test('a rejected paste makes no IDs or partial changes to the destination', () => {
  const group = selectionSnapshot(nodes, edges, ids);
  assert.equal(pasteSelection(nodes, edges, selectionSnapshot(nodes, edges, new Set())), null);
  assert.match(pasteSelection(Array(1999), [], group).error, /size limit/);
  assert.match(pasteSelection([], Array(5000), group).error, /size limit/);
  assert.match(pasteSelection([{ x: 0, y: 0, width: 3000, height: 3000 }], [], group).error, /No room/);
});
