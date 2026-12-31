// Mermaid flowchart labels support decimal entities. Quote every label, keep
// it on one line, and keep raw graph IDs out of the generated grammar.
function label(value) {
  return String(value ?? '').replace(/[\s\u0000-\u001f\u007f]+/gu, ' ').trim()
    .replace(/["#%&<>\\`|]/gu, character => '#' + character.codePointAt(0) + ';');
}

export function mermaidFlowchart(nodes, edges, { vertical = false, sample = false, partial = false } = {}) {
  const ids = new Map(nodes.map((node, index) => [node.id, 'n' + (index + 1)]));
  const lines = [];
  if (sample || partial) {
    const title = sample ? (partial ? 'Filtered sample topology' : 'Sample topology') : 'Partial topology';
    lines.push('---', 'title: ' + title, '---');
  }
  lines.push('flowchart ' + (vertical ? 'TB' : 'LR'));
  for (const node of nodes) {
    const name = label(node.name);
    const type = label(node.type);
    const title = name && type && name !== type ? name + ' · ' + type : name || type || 'Resource';
    lines.push(`  ${ids.get(node.id)}["${title}"]`);
  }
  for (const edge of edges) {
    const source = ids.get(edge.source);
    const target = ids.get(edge.target);
    if (!source || !target) continue;
    const caption = label(edge.label);
    lines.push(`  ${source} -->${caption ? '|"' + caption + '"|' : ''} ${target}`);
  }
  return lines.join('\n') + '\n';
}
