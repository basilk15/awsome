import assert from 'node:assert/strict';
import test from 'node:test';
import { filterView, loadViews, persistViews, toggleChoice, VIEW_STORAGE } from './savedViews.mjs';

const filters = { query: '  type:ec2 ', selectedTypes: ['ec2', 'ec2'], selectedRegions: ['us-east-1'] };
const view = filterView(' Workers ', filters);

test('saved views keep filter definitions only and normalize duplicate choices', () => {
  assert.deepEqual(filterView(' Workers ', { ...filters, profile: 'secret', pins: ['x'], graph: {} }),
    { name: 'Workers', query: 'type:ec2', selectedTypes: ['ec2'], selectedRegions: ['us-east-1'] });
  assert.equal(filterView('   ', filters), null);
  assert.equal(filterView('Too long', { ...filters, query: 'x'.repeat(1001) }), null);
  assert.equal(filterView('All', { query: '', selectedTypes: [], selectedRegions: [] }), null);
  assert.equal(filterView('Invalid', { ...filters, selectedRegions: [null] }), null);
  assert.equal(filterView('Too long', { ...filters, selectedTypes: ['x'.repeat(150)] }), null);
});

test('saved filters round-trip without silently changing missing region or type restrictions', () => {
  const data = new Map();
  const browser = { localStorage: { setItem: (k, v) => data.set(k, v), getItem: k => data.get(k) ?? null } };
  assert.deepEqual(loadViews(browser), { views: [] });
  assert.equal(persistViews([view], browser), null);
  assert.deepEqual(loadViews(browser), { views: [view] });
  data.set(VIEW_STORAGE, JSON.stringify([view, { ...view, name: 'workers' }]));
  assert.ok(loadViews(browser).error);
  data.set(VIEW_STORAGE, 'not JSON');
  assert.ok(loadViews(browser).error);
  assert.equal(data.get(VIEW_STORAGE), 'not JSON');
  assert.ok(loadViews({}).error);
  assert.ok(persistViews([], {}));
});

test('region choices support multi-select and removal without mutating input', () => {
  const first = ['us-east-1'];
  const second = toggleChoice(first, 'eu-west-1');
  assert.deepEqual(second, ['us-east-1', 'eu-west-1']);
  assert.deepEqual(toggleChoice(second, 'us-east-1'), ['eu-west-1']);
  assert.deepEqual(first, ['us-east-1']);
});
