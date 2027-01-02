import { countResourceIdentities, INCOMPLETE_INVENTORY_NOTICE, resourceIdentityLines, scanMetadata, singleLine } from './topologyReport.mjs';

export { INCOMPLETE_INVENTORY_NOTICE } from './topologyReport.mjs';

export function traceStepCaption(step, edgeLabel) {
  return (step.forward ? '→' : '←') + ' ' + edgeLabel(step.edge).data.fullLabel;
}

export function formatTopologyTrace({ context, regions, directed, start, path, byId, edgeLabel, incompleteInventory, exclusions = [] }) {
  const identityCounts = countResourceIdentities(byId.values());

  const lines = [
    'AWSome topology trace',
    '',
    ...scanMetadata(context, regions),
    'Search direction: ' + (directed ? 'Follow edge direction only' : 'Either direction'),
    '',
    'This trace describes recorded configuration relationships. It does not verify network reachability.'
  ];
  if (incompleteInventory) lines.push(INCOMPLETE_INVENTORY_NOTICE);
  if (exclusions.length) {
    lines.push('', 'Resources excluded from this trace: ' + exclusions.length);
    for (const graphId of exclusions) {
      const resource = byId.get(graphId);
      lines.push('Excluded: ' + singleLine(resource.name), ...resourceIdentityLines(resource, graphId, identityCounts));
    }
  }
  lines.push('', 'Arrows show the recorded edge direction relative to the listed order.');

  [start, ...path.map(step => step.id)].forEach((graphId, index) => {
    const resource = byId.get(graphId);
    lines.push('', (index + 1) + '. ' + singleLine(resource.name));
    if (index > 0) lines.push('   Incoming relationship: ' + singleLine(traceStepCaption(path[index - 1], edgeLabel)));
    lines.push(...resourceIdentityLines(resource, graphId, identityCounts));
  });
  return lines.join('\n') + '\n';
}
