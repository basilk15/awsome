import { deserializePlanningDocument, loadPlanningDocument, PLANNING_DOCUMENT_STORAGE_KEY } from './planningDocument.mjs';
import {
  PLANNING_DOCUMENT_LIBRARY_ENTRY_PREFIX,
  planningDocumentLibraryEntryKey,
  upsertPlanningDocument
} from './planning/documentLibrary.mjs';

export const MIGRATION_MARKER = 'awsome.electron.migration.v1';
const PENDING = '0';
const COMPLETE = '1';

function documentMigrationKey(entryKey) {
  return `${MIGRATION_MARKER}.document.${entryKey.slice(PLANNING_DOCUMENT_LIBRARY_ENTRY_PREFIX.length)}`;
}

export function migrateLegacyPlanning(entries, storage, serviceCatalog) {
  const warnings = [];
  const documents = new Map();
  let priorCurrent;
  let imported = 0;
  const last = entries?.[PLANNING_DOCUMENT_STORAGE_KEY];
  if (last != null) {
    try {
      priorCurrent = deserializePlanningDocument(last, serviceCatalog);
      documents.set(priorCurrent.id, priorCurrent);
    } catch (error) {
      warnings.push(`The prior current architecture could not be imported: ${error.message}`);
    }
  }

  for (const [key, raw] of Object.entries(entries || {})) {
    if (!key.startsWith(PLANNING_DOCUMENT_LIBRARY_ENTRY_PREFIX)) continue;
    try {
      if (storage.getItem(documentMigrationKey(key)) === COMPLETE) continue;
      const document = deserializePlanningDocument(raw, serviceCatalog);
      if (planningDocumentLibraryEntryKey(document.id) !== key) throw new Error('Document ID does not match its storage key');
      const candidate = documents.get(document.id);
      if (!candidate || Date.parse(document.updatedAt) > Date.parse(candidate.updatedAt)) {
        documents.set(document.id, document);
      }
    } catch (error) {
      warnings.push(`Architecture ${key.slice(PLANNING_DOCUMENT_LIBRARY_ENTRY_PREFIX.length)} could not be imported: ${error.message}`);
    }
  }

  const localCurrent = loadPlanningDocument(storage, serviceCatalog);
  const localCurrentId = localCurrent.restored ? localCurrent.document.id : null;
  for (const document of documents.values()) {
    try {
      const key = planningDocumentLibraryEntryKey(document.id);
      const progressKey = documentMigrationKey(key);
      if (storage.getItem(progressKey) === COMPLETE) continue;
      if (storage.getItem(key) == null && document.id !== localCurrentId) {
        // Reserve the space for the progress marker before writing the architecture.
        storage.setItem(progressKey, PENDING);
        upsertPlanningDocument(storage, document, serviceCatalog, { preserveUpdatedAt: true });
        imported += 1;
      }
      storage.setItem(progressKey, COMPLETE);
    } catch (error) {
      warnings.push(`Architecture ${document.id} could not be imported: ${error.message}`);
    }
  }

  if (priorCurrent) {
    try {
      if (storage.getItem(PLANNING_DOCUMENT_STORAGE_KEY) == null) {
        const existing = storage.getItem(planningDocumentLibraryEntryKey(priorCurrent.id));
        if (existing != null) storage.setItem(PLANNING_DOCUMENT_STORAGE_KEY, existing);
      }
    } catch (error) {
      warnings.push(`The prior current architecture could not be imported: ${error.message}`);
    }
  }
  if (entries?.['awsome.theme'] === 'dark' || entries?.['awsome.theme'] === 'light') {
    if (storage.getItem('awsome.theme') == null) storage.setItem('awsome.theme', entries['awsome.theme']);
  }
  return { imported, warnings };
}
