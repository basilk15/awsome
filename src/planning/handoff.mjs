import { mermaidFlowchart } from '../mermaid.mjs';
import { planningServiceByKey } from './services.mjs';

// Encode text in table cells and the heading. Replacing the pipe (including
// after a slash) keeps Markdown tables intact. Notes keep their line breaks.
function escapeMarkdown(value) {
  return String(value ?? '').trim()
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\\`*_{}[\]()#!~]/g, '\\$&')
    .replace(/\|/g, '&#124;')
    .replace(/\r\n?|\n/g, '<br>');
}

export function planningMermaid({ nodes, edges }) {
  return mermaidFlowchart(nodes.map(node => ({
    id: node.id, name: node.name, type: planningServiceByKey.get(node.serviceKey)?.name
  })), edges);
}

export function planningMarkdown({ name, nodes, edges }) {
  const numbered = new Map(nodes.map((node, i) => [node.id, `${i + 1}. ${escapeMarkdown(node.name)}`]));
  const lines = [
    '# ' + escapeMarkdown(name), '',
    `${nodes.length} service${nodes.length === 1 ? '' : 's'} · ${edges.length} connection${edges.length === 1 ? '' : 's'}`,
    ''
  ];
  // Keep embedded diagrams within typical Markdown renderer limits. Large
  // designs still have complete tables and a separate .mmd export.
  if (nodes.length && nodes.length <= 120 && edges.length <= 300) {
    const diagram = planningMermaid({ nodes, edges });
    if (diagram.length <= 40000) lines.push('```mermaid', diagram.trimEnd(), '```', '');
  }
  lines.push('## Services', '');
  if (nodes.length) {
    lines.push('| Service | AWS product | Notes |', '| --- | --- | --- |');
    for (const node of nodes) {
      const service = planningServiceByKey.get(node.serviceKey);
      lines.push(`| ${numbered.get(node.id)} | ${escapeMarkdown(service?.name ?? node.serviceKey)} | ${escapeMarkdown(node.note)} |`);
    }
  } else lines.push('No services yet.');
  lines.push('', '## Connections', '');
  if (edges.length) {
    lines.push('| From | To | Relationship |', '| --- | --- | --- |');
    for (const { source, target, label } of edges) {
      lines.push(`| ${numbered.get(source)} | ${numbered.get(target)} | ${escapeMarkdown(label)} |`);
    }
  } else lines.push('No connections yet.');
  return lines.join('\n') + '\n';
}
