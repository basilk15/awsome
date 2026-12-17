import assert from 'node:assert/strict';
import test from 'node:test';
import { getArchitecturePickerRows } from './architecturePicker.mjs';

const time = '2025-03-22T09:30:00.000Z';
const summary = (id, overrides = {}) => ({
  id, name: 'Shared plan', nodeCount: 2, edgeCount: 1, updatedAt: time, ...overrides
});

test('uses the displayed name, counts and localized time to identify look-alikes', () => {
  const options = [
    summary('abcdefgh-a1'),
    summary('abcdefgh-b1', { name: 'Shared \t\n plan', updatedAt: '2025-03-22T09:30:50.000Z' }),
    summary('later-date', { updatedAt: '2025-03-24T09:30:00.000Z' }),
    summary('ordinary', { name: 'Other plan' }),
    summary('different-services', { nodeCount: 1 }),
    summary('different-connections', { edgeCount: 0 })
  ];

  const rows = getArchitecturePickerRows(options);
  assert.deepEqual(rows.map(row => row.id), options.map(option => option.id));
  assert.equal(rows[1].name, 'Shared plan');
  assert.equal(rows[0].editedAtLabel, new Date(time).toLocaleString(undefined, {
    dateStyle: 'medium', timeStyle: 'short'
  }));
  assert.equal(rows[1].editedAtLabel, rows[0].editedAtLabel);
  assert.ok(rows[2].editedAtLabel);
  assert.notEqual(rows[2].editedAtLabel, rows[0].editedAtLabel);
  assert.deepEqual(rows.map(row => row.idLabel), ['abcdefgh-a', 'abcdefgh-b', '', '', '', '']);
  assert.deepEqual(rows.slice(3).map(row => row.editedAtLabel), ['', '', '']);
});

test('uses stable distinct IDs for missing and invalid timestamps', () => {
  const options = [
    summary('prefixxx', { updatedAt: undefined }),
    summary('prefixxx-additional', { updatedAt: 'not a date' }),
    summary('shortcue-unneeded', { updatedAt: null }),
    summary('valid-date')
  ];
  const rows = getArchitecturePickerRows(options);
  assert.deepEqual(rows.map(row => row.idLabel), ['prefixxx', 'prefixxx-', 'shortcue', '']);
  assert.deepEqual(rows.slice(0, 3).map(row => row.editedAtLabel), ['', '', '']);
  assert.ok(rows[3].editedAtLabel);
  assert.deepEqual(getArchitecturePickerRows(options.toReversed()), rows.toReversed());
});

test('includes the ID if only one look-alike has no timestamp', () => {
  const rows = getArchitecturePickerRows([
    summary('missing-date', { updatedAt: '' }),
    summary('valid-date')
  ]);
  assert.equal(rows[0].idLabel, 'missing-');
  assert.equal(rows[1].idLabel, '');
});

test('keeps IDs distinct when their whitespace could otherwise collapse', () => {
  const rows = getArchitecturePickerRows([
    summary('sharedid A'),
    summary('sharedid\tA')
  ]);
  assert.deepEqual(rows.map(row => row.idLabel), ['sharedid%20', 'sharedid%09']);
});

test('treats nonbreaking and ordinary whitespace as the same displayed name', () => {
  const rows = getArchitecturePickerRows([
    summary('plain-space-id'),
    summary('nbsp-id', { name: 'Shared\u00a0plan' }),
    summary('mixed-space-id', { name: 'Shared\t\u202f plan' })
  ]);
  assert.deepEqual(rows.map(row => row.name), ['Shared plan', 'Shared plan', 'Shared plan']);
  assert.ok(rows.every(row => row.editedAtLabel && row.idLabel));
  assert.equal(new Set(rows.map(row => row.idLabel)).size, rows.length);
});

test('keeps ID cues short and distinct when long Unicode IDs differ only in the middle', () => {
  const shared = '\u754c'.repeat(110);
  const options = ['A', 'B', 'C'].map(part => summary(shared + part + shared));
  const rows = getArchitecturePickerRows(options);
  assert.ok(rows.every(row => row.idLabel.length > 0 && row.idLabel.length <= 12));
  assert.equal(new Set(rows.map(row => row.idLabel)).size, rows.length);
  assert.deepEqual(getArchitecturePickerRows(options.toReversed()), rows.toReversed());
});

test('resolves a compact ID token collision in stable ID order', () => {
  const shared = '\u754c'.repeat(110);
  // These two IDs have the same compact hash.
  const options = ['1h97a0c', '1yp99r5'].map(part => summary(shared + part + shared));
  const rows = getArchitecturePickerRows(options);
  assert.deepEqual(rows.map(row => row.idLabel), ['#1z0anzq', '#1z0anzq-2']);
  assert.deepEqual(getArchitecturePickerRows(options.toReversed()), rows.toReversed());
});

test('keeps typical generated IDs recognizable by their eight-character prefix', () => {
  const rows = getArchitecturePickerRows([
    summary('205f180d-46f6-4157-bcc2-6dccb04c91ab'),
    summary('6d863054-bfac-42cb-950a-f89ddb36dd1e')
  ]);
  assert.deepEqual(rows.map(row => row.idLabel), ['205f180d', '6d863054']);
});
