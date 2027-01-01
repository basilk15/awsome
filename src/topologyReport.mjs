import { coverageGroups } from './topologyAnalysis.mjs';
import { isIpTargetRegistration } from './targetRegistration.mjs';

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

function removalHeader(title, context, regions, incompleteInventory) {
  const lines = [
    title,
    '',
    ...scanMetadata(context, regions),
    '',
    'This simulation follows recorded configuration relationships in either direction.',
    'Traffic, network reachability, and service outages are outside the scope of this simulation.'
  ];
  if (incompleteInventory) lines.push(INCOMPLETE_INVENTORY_NOTICE);
  return lines;
}

export function formatRemovalRanking({ context, regions, anchor, ranking, byId, incompleteInventory }) {
  const identityCounts = countResourceIdentities(byId.values());
  const lines = removalHeader('AWSome removal ranking', context, regions, incompleteInventory);
  if (context.origin === 'sample' || context.sample) lines.push('Sample topology.');
  if (context.filtered) lines.push('Filtered topology file. Only exported relationships are included.');
  lines.push(
    '', 'Anchor resource: ' + singleLine(byId.get(anchor).name), ...resourceIdentityLines(byId.get(anchor), anchor, identityCounts),
    '', 'Connected resources tested: ' + ranking.length,
    'Each removal is simulated separately. Counts exclude the removed resource and resources already disconnected from the anchor.'
  );
  ranking.forEach(({ id, disconnected }, i) => {
    const resource = byId.get(id);
    lines.push('', (i + 1) + '. ' + singleLine(resource.name), ...resourceIdentityLines(resource, id, identityCounts),
      '   Disconnected resources: ' + disconnected);
  });
  return lines.join('\n') + '\n';
}

export function formatRemovalSimulation({ context, regions, anchor, removed, removal, byId, incompleteInventory }) {
  const identityCounts = countResourceIdentities(byId.values());
  const lines = removalHeader('AWSome removal simulation', context, regions, incompleteInventory);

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

export function formatPlanCoverage({ context, regions, plan, rows, coverage, resourceType, incompleteInventory }) {
  const unplanned = new Set(coverage.unplanned.map(row => row.graphId));
  const linked = rows.filter(row => !unplanned.has(row.graphId));
  const groups = [{ title: 'Linked scanned resources', items: linked }, ...coverageGroups(coverage)];
  const lines = [
    'AWSome plan coverage', '', ...scanMetadata(context, regions), '',
    'Architecture: ' + singleLine(plan.name),
    'Architecture ID: ' + singleLine(plan.id),
    'Architecture updated at: ' + singleLine(plan.updatedAt), '',
    'Confirmed scan links: ' + linked.length + ' of ' + rows.length,
    'Matches use the imported resource identity, AWS profile, region, and IP target registration Availability Zone.',
    'Imports from other profiles, regions, or Terraform are excluded from this review.',
    'Includes the complete coverage results regardless of search or pagination.'
  ];
  if (incompleteInventory) lines.push(INCOMPLETE_INVENTORY_NOTICE);
  for (const group of groups) {
    lines.push('', group.title + ': ' + group.items.length);
    if (group.description) lines.push(group.description);
    group.items.forEach((item, index) => {
      lines.push('', `${index + 1}. ${singleLine(item.name)}`, '   Resource type: ' + singleLine(resourceType(item) || 'Unknown'));
      if (item.graphId) {
        lines.push('   Resource ID: ' + singleLine(item.id), '   Graph ID: ' + singleLine(item.graphId));
      } else {
        lines.push('   Plan node ID: ' + singleLine(item.id));
        if (item.resourceId) lines.push('   Resource ID: ' + singleLine(item.resourceId));
        if (item.liveNodeId) lines.push('   Imported graph ID: ' + singleLine(item.liveNodeId));
      }
      if (item.region || item.graphId || item.liveNodeId) lines.push('   Region: ' + singleLine(item.region || 'Unknown'));
      if (isIpTargetRegistration(item.graphId || item.liveNodeId) || item.liveResourceType === 'target_ip') {
        const zone = item.targetAvailabilityZone === undefined ? 'Not saved' : item.targetAvailabilityZone || 'Not reported';
        lines.push('   Availability Zone: ' + singleLine(zone));
      }
    });
  }
  return lines.join('\n') + '\n';
}
