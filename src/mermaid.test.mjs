import test from 'node:test';
import assert from 'node:assert/strict';
import { mermaidFlowchart } from './mermaid.mjs';

test('Mermaid keeps disconnected resources and labeled connections without internal IDs', () => {
  const chart = mermaidFlowchart([
    { id: 'first-private', name: 'Orders', type: 'AWS Lambda' },
    { id: 'second-private', name: 'Orders', type: 'AWS Lambda' },
    { id: 'alone', name: 'S3', type: 'S3' }
  ], [
    { source: 'first-private', target: 'second-private', label: 'Invokes' },
    { source: 'second-private', target: 'first-private' },
    { source: 'alone', target: 'absent' }
  ]);
  assert.equal(chart, [
    'flowchart LR', '  n1["Orders · AWS Lambda"]', '  n2["Orders · AWS Lambda"]', '  n3["S3"]',
    '  n1 -->|"Invokes"| n2', '  n2 --> n1', ''
  ].join('\n'));
});

test('Mermaid handles special characters without opening new statements or Markdown fences', () => {
  const chart = mermaidFlowchart([
    { id: 'a', name: 'API"]\n%% header <i> / آب' }, { id: 'b', name: '``` & #quot;' }
  ], [{ source: 'a', target: 'b', label: 'a|"b\\c\nnext' }], { vertical: true, partial: true, sample: true });
  assert.match(chart, /title: Filtered sample topology\n---\nflowchart TB/);
  assert.equal(chart.trim().split('\n').length, 7);
  assert.doesNotMatch(chart, /%%|<i>|```|&|#quot;/);
  assert.ok(chart.includes('آب'));
  assert.ok(chart.includes('a#124;#34;b#92;c next'));
});
