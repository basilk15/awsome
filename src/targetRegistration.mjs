import { splitLiveGraphId } from './liveRegions.mjs';

const TARGET_REGISTRATION_ID = /^(target_(?:ec2|ip|lambda|alb)-.+-(?:default|\d+))-\d+$/;

export function targetRegistrationBase(graphId) {
  // The last component is an inventory enumeration index, not AWS identity.
  const match = TARGET_REGISTRATION_ID.exec(splitLiveGraphId(graphId || '').localId);
  return match?.[1] || '';
}

export function isIpTargetRegistration(graphId) {
  return splitLiveGraphId(graphId || '').localId.startsWith('target_ip-');
}

export function capturedTargetAvailabilityZone(data) {
  const zone = data.details?.['Availability Zone'];
  return typeof zone === 'string' ? zone.trim() : '';
}

export function targetRegistrationIdentity(region, graphId, availabilityZone) {
  const base = targetRegistrationBase(graphId);
  if (!base) return '';
  if (!isIpTargetRegistration(graphId)) return JSON.stringify([region, base]);
  // Older plans omitted the zone entirely. An empty string records an actual
  // scan response without a zone, whereas undefined is an unknown old identity.
  return typeof availabilityZone === 'string' ? JSON.stringify([region, base, availabilityZone]) : '';
}
