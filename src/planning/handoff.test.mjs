import assert from 'node:assert/strict';
import test from 'node:test';
import { planningMarkdown, planningMermaid } from './handoff.mjs';

test('Markdown handoff disambiguates same-name endpoints and only includes user-facing details', () => {
  const nodes = ['private-id-a', 'private-id-b'].map(id => ({
    id, name: 'Orders', serviceKey: 'lambda', profile: 'private-profile',
    terraformAddress: 'private.terraform', note: 'Review the timeout'
  }));
  const edges = [{ source: nodes[0].id, target: nodes[1].id, label: 'Invokes' }];
  const report = planningMarkdown({ name: 'Order processing', nodes, edges });
  assert.match(report, /# Order processing\n\n2 services · 1 connection/);
  assert.match(report, /\| 1\. Orders \| AWS Lambda \| Review the timeout \|/);
  assert.match(report, /\| 1\. Orders \| 2\. Orders \| Invokes \|/);
  assert.doesNotMatch(report, /private/);
});

test('Markdown treats custom labels, HTML, pipes and formatting in notes as text', () => {
  const report = planningMarkdown({
    name: 'Try\n# Title & <b>',
    nodes: [{ id: '1', name: 'A|B', serviceKey: 's3', note: '![photo](https://example.org)\r\n<iframe>' }],
    edges: []
  });
  assert.ok(report.includes('Try<br>\\# Title &amp; &lt;b&gt;'));
  assert.ok(report.includes('A&#124;B'));
  assert.ok(report.includes('\\!\\[photo\\]\\(https://example.org\\)<br>&lt;iframe&gt;'));
  assert.match(report, /No connections yet/);
  assert.match(planningMarkdown({ name: 'Empty', nodes: [], edges: [] }), /No services yet/);
});

test('Markdown includes an editable diagram for small plans and complete tables for large plans', () => {
  const nodes = Array.from({ length: 121 }, (_, index) => ({
    name: 'Worker ' + index, id: 'private-' + index, serviceKey: 'lambda', note: 'Review'
  }));
  const edges = [{ source: 'private-1', target: 'private-2', label: 'Calls' }];
  const small = planningMarkdown({ name: 'Small', nodes: nodes.slice(0, 3), edges });
  assert.match(small, /```mermaid\nflowchart LR/);
  assert.ok(small.includes('n2 -->|"Calls"| n3'));
  const large = planningMarkdown({ name: 'Large', nodes, edges });
  assert.doesNotMatch(large, /```mermaid/);
  assert.match(large, /Worker 120/);
  const chart = planningMermaid({ nodes, edges });
  assert.ok(chart.includes('Worker 120 · AWS Lambda'));
  assert.doesNotMatch(chart, /private|Review/);
});
