import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayoutHistory, rememberLayout, stepLayout } from './layoutHistory.mjs';

const positions = (a, b = 10) => new Map([['first', { x: a, y: 0 }], ['second', { x: 20, y: b }]]);

test('undo and redo cover drags and arrangements, preserving edge direction and fit behavior', () => {
  const original = createLayoutHistory('vertical');
  const manual = rememberLayout(original, positions(1), positions(3));
  const layout = rememberLayout(manual, positions(3), positions(90, 80), 'horizontal');
  const undo = stepLayout(layout);
  assert.equal(undo.history.layout, 'vertical');
  assert.deepEqual(undo.positions, positions(3));
  assert.equal(undo.fit, true);
  const drag = stepLayout(undo.history);
  assert.deepEqual([...drag.positions], [['first', { x: 1, y: 0 }]]);
  assert.equal(drag.fit, false);
  const again = stepLayout(stepLayout(drag.history, true).history, true);
  assert.deepEqual(again.history, layout);
  assert.deepEqual(again.positions, positions(90, 80));
});

test('clicks leave redo intact, while new edits start a fresh branch', () => {
  const initial = createLayoutHistory();
  assert.equal(stepLayout(initial), null);
  assert.equal(stepLayout(initial, true), null);
  const moved = rememberLayout(initial, positions(1), positions(2));
  const undone = stepLayout(moved).history;
  assert.equal(rememberLayout(undone, positions(1), positions(1)), undone);
  const switched = rememberLayout(undone, positions(1), positions(1), 'grid');
  assert.equal(switched.future.length, 0);
  assert.equal(switched.past.length, 1);
  assert.equal(stepLayout(switched).history.layout, 'reset');
});

test('renderer position updates cannot mutate saved coordinates and edit history is bounded', () => {
  const start = positions(0);
  const end = positions(1);
  const moved = rememberLayout(createLayoutHistory(), start, end);
  start.get('first').x = 999;
  end.get('first').x = 888;
  const result = stepLayout(moved);
  assert.equal(result.positions.get('first').x, 0);
  result.positions.get('first').x = 777;
  assert.equal(stepLayout(moved).positions.get('first').x, 0);
  let history = moved;
  for (let i = 1; i < 50; i++) history = rememberLayout(history, positions(i), positions(i + 1));
  assert.equal(history.past.length, 30);
  assert.equal(history.past[0].moves[0].from.x, 20);
});

test('very large arrangements retain the most recent 30,000 moves', () => {
  let history = createLayoutHistory();
  const batch = x => new Map(Array.from({ length: 8000 }, (_, id) => [id, { x, y: 0 }]));
  for (let i = 0; i < 5; i++) history = rememberLayout(history, batch(i), batch(i + 1));
  assert.equal(history.past.length, 3);
  assert.equal(history.past[0].moves[0].from.x, 2);
});
