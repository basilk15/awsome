export const INCOMPLETE_INVENTORY_NOTICE = 'This scan has incomplete inventory. Some resources and connections may be missing.';

const escapes = { '\\': '\\\\', '\n': '\\n', '\r': '\\r', '\t': '\\t' };

export function singleLine(value) {
  // Keep scan data on its own line and make embedded control characters visible.
  return String(value ?? '').replace(/[\\\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, character =>
    escapes[character] ?? '\\u{' + character.codePointAt(0).toString(16) + '}');
}

export function scanMetadata({ profile, loadedAt }, regions) {
  return [
    'Scan profile: ' + singleLine(profile),
    'Scan regions: ' + regions.map(singleLine).join(', '),
    'Captured at: ' + singleLine(loadedAt)
  ];
}

function resourceIdentity({ id, region }) {
  return JSON.stringify([id, region]);
}

export function countResourceIdentities(resources) {
  const counts = new Map();
  for (const resource of resources) {
    const identity = resourceIdentity(resource);
    counts.set(identity, (counts.get(identity) ?? 0) + 1);
  }
  return counts;
}

export function resourceIdentityLines(resource, graphId, identityCounts) {
  const lines = ['   Resource ID: ' + singleLine(resource.id), '   Region: ' + singleLine(resource.region || 'Unknown')];
  if (identityCounts.get(resourceIdentity(resource)) > 1) lines.push('   Graph ID: ' + singleLine(graphId));
  return lines;
}

export function formatRemovalSimulation({ context, regions, anchor, removed, removal, byId, incompleteInventory }) {
  const identityCounts = countResourceIdentities(byId.values());
  const lines = [
    'AWSome removal simulation',
    '',
    ...scanMetadata(context, regions),
    '',
    'This simulation follows recorded configuration relationships in either direction.',
    'Traffic, network reachability, and service outages are outside the scope of this simulation.'
  ];
  if (incompleteInventory) lines.push(INCOMPLETE_INVENTORY_NOTICE);

  const anchorResource = byId.get(anchor);
  const removedResource = byId.get(removed);
  lines.push(
    '', 'Anchor resource: ' + singleLine(anchorResource.name), ...resourceIdentityLines(anchorResource, anchor, identityCounts),
    '', 'Removed resource: ' + singleLine(removedResource.name), ...resourceIdentityLines(removedResource, removed, identityCounts),
    '', 'Disconnected resources: ' + removal.detached.length, 'Retained resources: ' + removal.retained
  );

  if (removal.detached.length === 0) lines.push('', 'No resources lost their connection to the anchor.');
  removal.detached.forEach((graphId, index) => {
    const resource = byId.get(graphId);
    lines.push('', (index + 1) + '. ' + singleLine(resource.name), ...resourceIdentityLines(resource, graphId, identityCounts));
  });
  return lines.join('\n') + '\n';
}
