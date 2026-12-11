export const INCOMPLETE_INVENTORY_NOTICE = 'This scan has incomplete inventory. Some resources and connections may be missing.';

const escapes = { '\\': '\\\\', '\n': '\\n', '\r': '\\r', '\t': '\\t' };

function singleLine(value) {
  // Keep scan data on its own line and make embedded control characters visible.
  return String(value ?? '').replace(/[\\\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, character =>
    escapes[character] ?? '\\u{' + character.codePointAt(0).toString(16) + '}');
}

export function traceStepCaption(step, edgeLabel) {
  return (step.forward ? '→' : '←') + ' ' + edgeLabel(step.edge).data.fullLabel;
}

function resourceIdentity({ id, region }) {
  return JSON.stringify([id, region]);
}

export function formatTopologyTrace({ context, regions, directed, start, path, byId, edgeLabel, incompleteInventory }) {
  const identityCounts = new Map();
  for (const resource of byId.values()) {
    const identity = resourceIdentity(resource);
    identityCounts.set(identity, (identityCounts.get(identity) ?? 0) + 1);
  }

  const lines = [
    'AWSome topology trace',
    '',
    'Scan profile: ' + singleLine(context.profile),
    'Scan regions: ' + regions.map(singleLine).join(', '),
    'Captured at: ' + singleLine(context.loadedAt),
    'Search direction: ' + (directed ? 'Follow edge direction only' : 'Either direction'),
    '',
    'This trace describes recorded configuration relationships. It does not verify network reachability.'
  ];
  if (incompleteInventory) lines.push(INCOMPLETE_INVENTORY_NOTICE);
  lines.push('', 'Arrows show the recorded edge direction relative to the listed order.');

  [start, ...path.map(step => step.id)].forEach((graphId, index) => {
    const resource = byId.get(graphId);
    lines.push('', (index + 1) + '. ' + singleLine(resource.name));
    if (index > 0) lines.push('   Incoming relationship: ' + singleLine(traceStepCaption(path[index - 1], edgeLabel)));
    lines.push('   Resource ID: ' + singleLine(resource.id), '   Region: ' + singleLine(resource.region || 'Unknown'));
    if (identityCounts.get(resourceIdentity(resource)) > 1) lines.push('   Graph ID: ' + singleLine(graphId));
  });
  return lines.join('\n') + '\n';
}
