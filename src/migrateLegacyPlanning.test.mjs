import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlanningDocument, PLANNING_DOCUMENT_STORAGE_KEY } from './planningDocument.mjs';
import {
  deletePlanningDocumentFromLibrary,
  listPlanningDocuments,
  PLANNING_DOCUMENT_LIBRARY_INDEX_KEY,
  planningDocumentLibraryEntryKey
} from './planning/documentLibrary.mjs';
import { migrateLegacyPlanning } from './migrateLegacyPlanning.mjs';

const catalog = [{ key: 'ec2', name: 'Amazon EC2' }];
const date = '2026-07-28T10:00:00.000Z';
const document = (id, name) => createPlanningDocument({ id, name, now: date });

function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

test('imports valid architectures and keeps a newer Electron entry on conflict', () => {
  const current = document('current', 'Electron copy');
  const old = document('old', 'Tauri copy');
  const target = storage({ [planningDocumentLibraryEntryKey('current')]: JSON.stringify(current) });
  const source = {
    [planningDocumentLibraryEntryKey('current')]: JSON.stringify(document('current', 'Old copy')),
    [planningDocumentLibraryEntryKey('old')]: JSON.stringify(old),
    [PLANNING_DOCUMENT_STORAGE_KEY]: JSON.stringify(old),
    'awsome.theme': 'dark'
  };
  const result = migrateLegacyPlanning(source, target, catalog);
  assert.equal(result.warnings.length, 0);
  assert.equal(JSON.parse(target.getItem(planningDocumentLibraryEntryKey('current'))).name, 'Electron copy');
  assert.equal(target.getItem('awsome.theme'), 'dark');
  assert.deepEqual(listPlanningDocuments(target, catalog).summaries.map(({ id }) => id).sort(), ['current', 'old']);
  assert.equal(migrateLegacyPlanning(source, target, catalog).imported, 0);
});

test('prior current selection cannot replace a conflicting Electron architecture', () => {
  const current = document('same', 'Electron copy');
  const target = storage({ [planningDocumentLibraryEntryKey('same')]: JSON.stringify(current) });
  migrateLegacyPlanning({ [PLANNING_DOCUMENT_STORAGE_KEY]: JSON.stringify(document('same', 'Tauri copy')) }, target, catalog);
  assert.equal(JSON.parse(target.getItem(PLANNING_DOCUMENT_STORAGE_KEY)).name, 'Electron copy');
});

test('imports the freshest valid copy of the prior current architecture', () => {
  const key = planningDocumentLibraryEntryKey('same');
  const older = document('same', 'Older copy');
  const newer = { ...document('same', 'Newest copy'), updatedAt: '2026-07-29T10:00:00.000Z' };
  for (const [library, current] of [[older, newer], [newer, older]]) {
    const target = storage();
    const entries = {
      [key]: JSON.stringify(library),
      [PLANNING_DOCUMENT_STORAGE_KEY]: JSON.stringify(current)
    };

    const result = migrateLegacyPlanning(entries, target, catalog);

    assert.deepEqual(result, { imported: 1, warnings: [] });
    assert.equal(JSON.parse(target.getItem(key)).name, 'Newest copy');
    assert.equal(JSON.parse(target.getItem(PLANNING_DOCUMENT_STORAGE_KEY)).name, 'Newest copy');
  }
});

test('preserves an Electron current save absent from the library', () => {
  const key = planningDocumentLibraryEntryKey('same');
  const current = JSON.stringify(document('same', 'Electron copy'));
  const target = storage({ [PLANNING_DOCUMENT_STORAGE_KEY]: current });
  const source = { [key]: JSON.stringify(document('same', 'Tauri copy')) };

  const result = migrateLegacyPlanning(source, target, catalog);

  assert.deepEqual(result, { imported: 0, warnings: [] });
  assert.equal(target.getItem(PLANNING_DOCUMENT_STORAGE_KEY), current);
  assert.equal(target.getItem(key), null);
});

test('retries unhandled entries without restoring architectures deleted after a partial migration', () => {
  const target = storage();
  const imported = planningDocumentLibraryEntryKey('imported');
  const broken = planningDocumentLibraryEntryKey('broken');
  const active = JSON.stringify(document('imported', 'Imported'));
  const source = { [imported]: active, [PLANNING_DOCUMENT_STORAGE_KEY]: active, [broken]: '{bad' };
  assert.equal(migrateLegacyPlanning(source, target, catalog).warnings.length, 1);

  deletePlanningDocumentFromLibrary(target, 'imported', catalog);
  target.removeItem(PLANNING_DOCUMENT_STORAGE_KEY);
  assert.equal(migrateLegacyPlanning(source, target, catalog).warnings.length, 1);
  assert.equal(target.getItem(imported), null);
  assert.equal(target.getItem(PLANNING_DOCUMENT_STORAGE_KEY), null);

  source[broken] = JSON.stringify(document('broken', 'Repaired'));
  assert.deepEqual(migrateLegacyPlanning(source, target, catalog), { imported: 1, warnings: [] });
  assert.deepEqual(listPlanningDocuments(target, catalog).summaries.map(({ id }) => id), ['broken']);
});

test('retries an architecture if writing its library index previously failed', () => {
  const target = storage();
  const key = planningDocumentLibraryEntryKey('retry');
  const source = { [key]: JSON.stringify(document('retry', 'Retry import')) };
  const setItem = target.setItem;
  target.setItem = (name, value) => {
    if (name === PLANNING_DOCUMENT_LIBRARY_INDEX_KEY) throw new Error('Cannot write index');
    setItem(name, value);
  };

  assert.equal(migrateLegacyPlanning(source, target, catalog).warnings.length, 1);
  assert.equal(target.getItem(key), null);

  target.setItem = setItem;
  assert.deepEqual(migrateLegacyPlanning(source, target, catalog), { imported: 1, warnings: [] });
  assert.equal(JSON.parse(target.getItem(key)).name, 'Retry import');
});

test('invalid prior entries are reported without replacing current data', () => {
  const target = storage();
  const result = migrateLegacyPlanning({ [planningDocumentLibraryEntryKey('broken')]: '{bad' }, target, catalog);
  assert.equal(result.imported, 0);
  assert.equal(result.warnings.length, 1);
  assert.equal(target.getItem(planningDocumentLibraryEntryKey('broken')), null);
});
