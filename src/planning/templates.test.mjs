import { PLANNING_SERVICES } from './services.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlanningDocument, deserializePlanningDocument, serializePlanningDocument } from '../planningDocument.mjs';
import { buildPlanningTemplateGraph, PLANNING_TEMPLATES } from './templates.mjs';

test('a starter architecture round-trips as an ordinary editable planning document', () => {
  const catalog = PLANNING_SERVICES;
  const api = PLANNING_TEMPLATES.find(({ id }) => id === 'serverless-api');
  const graph = buildPlanningTemplateGraph(api);
  const document = { ...createPlanningDocument({ name: api.name }), ...graph };
  const restored = deserializePlanningDocument(serializePlanningDocument(document, catalog), catalog);
  assert.deepEqual(restored.nodes.map(({ serviceKey }) => serviceKey), ['api', 'lambda', 'dynamodb']);
  assert.deepEqual(restored.edges.map(({ source, target, label }) => [source, target, label]), [
    ['api', 'function', 'Invokes'],
    ['function', 'table', 'Reads and writes']
  ]);
  assert(restored.nodes.every(node => node.provenance === undefined));

  for (const template of PLANNING_TEMPLATES) {
    const first = buildPlanningTemplateGraph(template);
    const fresh = buildPlanningTemplateGraph(template);
    first.nodes[0].name = 'Renamed service';
    first.edges[0].label = 'Renamed connection';
    assert.deepEqual(buildPlanningTemplateGraph(template), fresh);
    const saved = { ...createPlanningDocument({ name: template.name }), ...fresh };
    assert.deepEqual(deserializePlanningDocument(serializePlanningDocument(saved, catalog), catalog), saved);
  }
});
