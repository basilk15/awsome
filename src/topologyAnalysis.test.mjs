import test from 'node:test';
import assert from 'node:assert/strict';
import { connectionGroups, filterCoverageItems, indexTopology, rankRemovals, reviewPlan, simulateRemoval, tracePath } from './topologyAnalysis.mjs';
import { convertLiveTopologyToPlan } from './planning/liveTopology.mjs';
import { createPlanningDocument, deserializePlanningDocument, serializePlanningDocument } from './planningDocument.mjs';
import { resourceInventoryRows } from './resourceInventory.mjs';

const index = indexTopology({
  nodes: ['a', 'b', 'c', 'd', 'e', 'x'].map(id => ({ data: { id } })),
  edges: ['ab', 'ac', 'bc', 'bd', 'de'].map(([source, target]) => ({ data: { source, target } }))
});

test('shortest relationship paths respect direction and retain the actual edges', () => {
  assert.equal(tracePath(index, 'e', 'a', true), null);
  assert.deepEqual(tracePath(index, 'e', 'a', false).map(s => [s.id, s.forward]), [['d', false], ['b', false], ['a', false]]);
  assert.equal(tracePath(index, 'a', 'x', false), null);
});

test('tracing around resources finds the shortest remaining path without changing the graph', () => {
  const edges = ['ab', 'bf', 'ac', 'dc', 'df', 'ae', 'eg', 'gh', 'hf', 'ca', 'cc']
    .map(([source, target]) => ({ data: { source, target } }));
  const graph = indexTopology({ nodes: [...'abcdefgh'].map(id => ({ data: { id } })), edges });
  const alternate = tracePath(graph, 'a', 'f', false, ['b']);
  assert.deepEqual(alternate.map(step => step.id), ['c', 'd', 'f']);
  assert.equal(alternate[1].edge, edges[3]);
  assert.equal(alternate[1].forward, false);
  assert.deepEqual(tracePath(graph, 'a', 'f', true, ['b']).map(step => step.id), ['e', 'g', 'h', 'f']);
  assert.deepEqual(tracePath(graph, 'a', 'f', false, ['b', 'c']).map(step => step.id), ['e', 'g', 'h', 'f']);
  assert.equal(tracePath(graph, 'a', 'f', false, ['b', 'c', 'e']), null);
  assert.equal(tracePath(graph, 'a', 'f', false, ['a']), null);
  assert.equal(tracePath(graph, 'a', 'f', false, ['f']), null);
  assert.deepEqual(tracePath(graph, 'a', 'f', false).map(step => step.id), ['b', 'f']);
});

test('removal excludes existing islands and accounts for alternate connections', () => {
  assert.deepEqual(simulateRemoval(index, 'a', 'b'), { detached: ['d', 'e'], retained: 1 });
  assert.deepEqual(simulateRemoval(index, 'a', 'c'), { detached: [], retained: 3 });
  assert.equal(simulateRemoval(index, 'a', 'x'), null);
});

test('removals rank only connected candidates, including ties, cycles and parallel edges', () => {
  const graph = indexTopology({
    nodes: [...'abcdefx'].map(id => ({ data: { id } })),
    edges: ['ba', 'ab', 'ba', 'bc', 'cb', 'bb', 'bd', 'de', 'eb', 'ef', 'xx']
      .map(([source, target]) => ({ data: { source, target } }))
  });
  assert.deepEqual(rankRemovals(graph, 'a'), [
    { id: 'b', disconnected: 4 }, { id: 'e', disconnected: 1 },
    { id: 'c', disconnected: 0 }, { id: 'd', disconnected: 0 }, { id: 'f', disconnected: 0 }
  ]);
  assert.deepEqual(rankRemovals(graph, 'x'), []);
  assert.deepEqual(rankRemovals(graph, 'missing'), []);
});

test('ranking agrees with individual simulations for every five-node simple graph and anchor', () => {
  const ids = [...'abcde'];
  const nodes = ids.map(id => ({ data: { id } }));
  const pairs = ids.flatMap((source, i) => ids.slice(i + 1).map(target => ({ data: { source, target } })));
  for (let mask = 0; mask < 2 ** pairs.length; mask++) {
    const graph = indexTopology({ nodes, edges: pairs.filter((_, i) => mask & (1 << i)) });
    for (const anchor of ids) {
      const expected = ids.flatMap(id => {
        const removal = simulateRemoval(graph, anchor, id);
        return removal ? [{ id, disconnected: removal.detached.length }] : [];
      }).sort((a, b) => b.disconnected - a.disconnected);
      assert.deepEqual(rankRemovals(graph, anchor), expected);
    }
  }
});

test('deep topologies do not require recursion or a detached list for every resource', () => {
  const nodes = Array.from({ length: 10000 }, (_, i) => ({ data: { id: String(i) } }));
  const edges = nodes.slice(1).map(({ data }, i) => ({ data: { source: String(i), target: data.id } }));
  const ranked = rankRemovals(indexTopology({ nodes, edges }), '0');
  assert.equal(ranked.length, 9999);
  assert.deepEqual(ranked[0], { id: '1', disconnected: 9998 });
  assert.deepEqual(ranked.at(-1), { id: '9999', disconnected: 0 });
});

test('plan coverage scopes imported identities and preserves manual services', () => {
  const node = { provenance: 'imported-from-live', profile: 'prod', region: 'west', liveNodeId: 'a' };
  const unseen = { ...node, liveNodeId: 'other' };
  const local = { id: 'planned' };
  const rows = ['a', 'b'].map(graphId => ({ graphId, region: 'west' }));
  const nodes = [node, unseen, { ...node, region: 'east' }, { ...node, profile: 'dev' }, local];
  assert.deepEqual(reviewPlan(rows, { nodes }, 'prod', ['west']), { unplanned: [rows[1]], unseen: [unseen], unverified: [], local: [local] });
});

test('plan coverage matches single-region and multi-region IDs without crossing regions', () => {
  const region = 'us-east-1';
  const otherRegion = 'us-west-2';
  const node = { provenance: 'imported-from-live', profile: 'prod', region, liveNodeId: 'ec2:i-123' };
  const matching = { region, graphId: 'us-east-1::ec2:i-123' };
  const other = { region: otherRegion, graphId: 'us-west-2::ec2:i-123' };
  assert.deepEqual(reviewPlan([matching, other], { nodes: [node] }, 'prod', [region, otherRegion]), {
    unplanned: [other], unseen: [], unverified: [], local: []
  });
});

const region = 'us-iso-east-1';
const context = { profile: 'prod', region, regions: [region] };
const targetGroupArn = `arn:aws-iso:elasticloadbalancing:${region}:123456789012:targetgroup/${'g'.repeat(32)}/0123456789abcdef`;
const lambdaArn = `arn:aws-iso:lambda:${region}:123456789012:function:${'f'.repeat(64)}:${'q'.repeat(128)}`;
const longLocalId = `target_lambda-${targetGroupArn}-${lambdaArn}-default-0`;
const scopedId = `${region}::${longLocalId}`;
const row = (graphId, rowRegion = region) => ({ graphId, region: rowRegion });
const imported = (liveNodeId) => ({ provenance: 'imported-from-live', profile: 'prod', region, liveNodeId });

test('plan coverage retains full live identity after an imported plan round-trips', () => {
  const graph = { nodes: [{ data: { id: scopedId, label: lambdaArn, type: 'target_lambda' } }], edges: [] };
  const converted = convertLiveTopologyToPlan(graph, context);
  const catalog = ['target_lambda'];
  const saved = deserializePlanningDocument(serializePlanningDocument({ ...createPlanningDocument(), ...converted }, catalog), catalog);
  const live = resourceInventoryRows(graph.nodes, context, {});
  assert.equal(saved.nodes[0].liveNodeId, scopedId);
  assert.deepEqual(reviewPlan(live, saved, context.profile, context.regions), { unplanned: [], unseen: [], unverified: [], local: [] });
});

test('plan coverage recovers a uniquely truncated legacy identity in either region format', () => {
  const otherRegion = 'us-iso-west-1';
  const outOfRegion = row(`${otherRegion}::${longLocalId}`, otherRegion);
  for (const [previousId, currentId] of [[scopedId, longLocalId], [longLocalId, scopedId]]) {
    const previous = imported(previousId.slice(0, 320));
    const matching = row(currentId);
    assert.deepEqual(reviewPlan([matching, outOfRegion], { nodes: [previous] }, context.profile, [region, otherRegion]), {
      unplanned: [outOfRegion], unseen: [], unverified: [], local: []
    });
  }
});

test('plan coverage leaves ambiguous legacy prefixes unmatched and prefers an exact identity', () => {
  const oldId = longLocalId.slice(0, 320);
  const previous = imported(oldId);
  const first = row(scopedId);
  const second = row(`${longLocalId}-another`);
  assert.deepEqual(reviewPlan([first, second], { nodes: [previous] }, context.profile, context.regions), {
    unplanned: [first, second], unseen: [previous], unverified: [], local: []
  });
  const exact = row(`${region}::${oldId}`);
  assert.deepEqual(reviewPlan([first, exact], { nodes: [previous] }, context.profile, context.regions), {
    unplanned: [first], unseen: [], unverified: [], local: []
  });
});

test('plan coverage checks the stored AWS resource ID before recovering a legacy prefix', () => {
  const previous = { ...imported(scopedId.slice(0, 320)), resourceId: lambdaArn.slice(0, 240) };
  const matching = { ...row(longLocalId), id: lambdaArn };
  const replacedArn = lambdaArn.slice(0, -28) + 'v'.repeat(28);
  const replaced = { ...row(longLocalId.replace(lambdaArn, replacedArn)), id: replacedArn };
  assert.deepEqual(reviewPlan([matching], { nodes: [previous] }, context.profile, context.regions), {
    unplanned: [], unseen: [], unverified: [], local: []
  });
  assert.deepEqual(reviewPlan([replaced], { nodes: [previous] }, context.profile, context.regions), {
    unplanned: [replaced], unseen: [previous], unverified: [], local: []
  });
});

test('plan coverage matches target registrations after their native enumeration index changes', () => {
  const target = `target_ec2-${targetGroupArn}-i-02`;
  const previous = imported(`${region}::${target}-443-1`);
  const original = row(`${target}-443-0`);
  const otherPort = row(`${target}-8443-0`);
  const ordinary = imported('ec2-i-02-1');
  const otherResource = row('ec2-i-02-0');
  assert.deepEqual(reviewPlan([original, otherPort, otherResource], { nodes: [previous, ordinary] }, context.profile, context.regions), {
    unplanned: [otherPort, otherResource], unseen: [ordinary], unverified: [], local: []
  });
});

test('plan coverage accounts for exact target registrations before matching unique reindexed registrations', () => {
  const target = `target_ec2-${targetGroupArn}-i-02-443`;
  const exact = imported(`${target}-0`);
  const previous = imported(`${target}-3`);
  const exactRow = row(`${region}::${target}-0`);
  const reindexed = row(`${region}::${target}-1`);
  assert.deepEqual(reviewPlan([exactRow, reindexed], { nodes: [exact, previous] }, context.profile, context.regions), {
    unplanned: [], unseen: [], unverified: [], local: []
  });
  const otherPrevious = imported(`${target}-4`);
  assert.deepEqual(reviewPlan([exactRow, reindexed], { nodes: [exact, previous, otherPrevious] }, context.profile, context.regions), {
    unplanned: [reindexed], unseen: [previous, otherPrevious], unverified: [], local: []
  });
  const secondReindexed = row(`${target}-2`);
  assert.deepEqual(reviewPlan([exactRow, reindexed, secondReindexed], { nodes: [exact, previous] }, context.profile, context.regions), {
    unplanned: [reindexed, secondReindexed], unseen: [previous], unverified: [], local: []
  });
});

function ipGraph(registrations, qualified = true) {
  return { nodes: registrations.map(({ zone, index = 0, port = 443 }) => ({ data: {
    id: `${qualified ? `${region}::` : ''}target_ip-${targetGroupArn}-2001:db8::42-${port}-${index}`,
    label: '2001:db8::42', type: 'target_ip', ...(zone !== undefined ? { details: { 'Availability Zone': zone } } : {})
  } })), edges: [] };
}

function ipPlan(registrations) {
  const converted = convertLiveTopologyToPlan(ipGraph(registrations), context);
  return deserializePlanningDocument(serializePlanningDocument({ ...createPlanningDocument(), ...converted }, ['target_ip']), ['target_ip']);
}

const coverageForIp = (plan, registrations, graph = {}) => {
  const rows = resourceInventoryRows(ipGraph(registrations, false).nodes, context, {});
  return { rows, result: reviewPlan(rows, plan, context.profile, context.regions, graph) };
};

test('coverage compares IP registration zones before raw graph IDs and survives reindexing and plan JSON', () => {
  const first = { zone: `${region}a`, index: 0 };
  const second = { zone: `${region}b`, index: 1 };
  const plan = ipPlan([first]);
  const replaced = coverageForIp(plan, [{ ...second, index: 0 }]);
  assert.equal(plan.nodes[0].targetAvailabilityZone, first.zone);
  assert.deepEqual(replaced.result, { unplanned: replaced.rows, unseen: plan.nodes, unverified: [], local: [] });
  const both = coverageForIp(plan, [{ ...second, index: 0 }, { ...first, index: 1 }]);
  assert.deepEqual(both.result, { unplanned: [both.rows[0]], unseen: [], unverified: [], local: [] });
  const reordered = coverageForIp(ipPlan([first, second]), [{ ...second, index: 0 }, { ...first, index: 1 }]);
  assert.deepEqual(reordered.result, { unplanned: [], unseen: [], unverified: [], local: [] });
});

test('coverage withholds a link when an old plan lacks the zone or registration identity is ambiguous', () => {
  const first = { zone: `${region}a`, index: 0 };
  const plan = ipPlan([first]);
  const legacy = { ...plan, nodes: plan.nodes.map(({ targetAvailabilityZone, ...node }) => node) };
  const unknown = coverageForIp(legacy, [first]);
  assert.deepEqual(unknown.result, { unplanned: unknown.rows, unseen: [], unverified: legacy.nodes, local: [] });
  const absent = coverageForIp(legacy, []);
  assert.deepEqual(absent.result, { unplanned: [], unseen: legacy.nodes, unverified: [], local: [] });
  const duplicate = coverageForIp(plan, [first, { ...first, index: 1 }]);
  assert.deepEqual(duplicate.result, { unplanned: duplicate.rows, unseen: [], unverified: plan.nodes, local: [] });
  const missingZone = coverageForIp(plan, [{}]);
  assert.deepEqual(missingZone.result, { unplanned: missingZone.rows, unseen: [], unverified: plan.nodes, local: [] });
  const noZonePlan = ipPlan([{}]);
  assert.equal(noZonePlan.nodes[0].targetAvailabilityZone, '');
  const noZoneAgain = coverageForIp(noZonePlan, [{ index: 5 }]);
  assert.deepEqual(noZoneAgain.result, { unplanned: [], unseen: [], unverified: [], local: [] });
  const mixedZones = coverageForIp(noZonePlan, [{ index: 5 }, first]);
  assert.deepEqual(mixedZones.result, { unplanned: mixedZones.rows, unseen: [], unverified: noZonePlan.nodes, local: [] });
  const incompleteIdentity = { nodes: [{ ...legacy.nodes[0], liveNodeId: undefined }] };
  assert.deepEqual(coverageForIp(incompleteIdentity, []).result, { unplanned: [], unseen: [], unverified: incompleteIdentity.nodes, local: [] });
  const differentPort = coverageForIp(plan, [{ ...first, port: 8443 }]);
  assert.deepEqual(differentPort.result, { unplanned: differentPort.rows, unseen: plan.nodes, unverified: [], local: [] });
});

test('IP registration coverage preserves region, profile and incomplete inventory boundaries', () => {
  const first = { zone: `${region}a` };
  const plan = ipPlan([first]);
  const otherRegion = 'us-east-1';
  const current = resourceInventoryRows(ipGraph([first], false).nodes, context, {})[0];
  const elsewhere = { ...current, region: otherRegion };
  const otherProfile = { ...plan.nodes[0], profile: 'another' };
  const partial = reviewPlan([elsewhere, current], { nodes: [otherProfile, ...plan.nodes] }, context.profile,
    [region, otherRegion], { coverage: [{ region, unavailableTypes: ['target_ip'] }] });
  assert.deepEqual(partial, { unplanned: [elsewhere], unseen: [], unverified: [], local: [] });
  const unavailable = coverageForIp(plan, [{ zone: `${region}b` }], { coverage: [{ region, unavailableTypes: ['target_ip'] }] });
  assert.deepEqual(unavailable.result, { unplanned: unavailable.rows, unseen: [], unverified: plan.nodes, local: [] });
});

function liveImport(liveNodeId, liveResourceType, region = 'us-east-1') {
  return { provenance: 'imported-from-live', profile: 'prod', region, liveNodeId, liveResourceType };
}

test('partial coverage resolves reindexed targets and legacy IDs before reporting unknowns', () => {
  const target = `target_ec2-${targetGroupArn}-i-02-443`;
  const reindexed = liveImport(`${target}-3`, 'target_ec2', region);
  const legacy = liveImport(scopedId.slice(0, 320), 'target_lambda', region);
  const missing = liveImport(`${targetGroupArn}-missing`, 'target_ec2', region);
  const graph = { coverage: [{ region, unavailableTypes: ['target_ec2', 'target_lambda'] }] };
  const live = [row(`${target}-0`), row(scopedId)];
  const plan = { nodes: [reindexed, legacy, missing] };

  assert.deepEqual(reviewPlan(live, plan, context.profile, context.regions, graph), {
    unplanned: [], unseen: [], unverified: [missing], local: []
  });
});

test('partial inventory separates unavailable types from covered absences and keeps positive matches', () => {
  const region = 'us-east-1';
  const found = liveImport('subnet-found', 'subnet');
  const subnet = liveImport('subnet-missing', 'subnet');
  const vpc = liveImport('vpc-missing', 'vpc');
  const legacy = liveImport('legacy');
  const local = { id: 'local' };
  const rows = [{ graphId: 'subnet-found', region }, { graphId: 'vpc-unplanned', region }];
  const nodes = [found, subnet, vpc, legacy, local,
    { ...subnet, profile: 'dev' }, { ...subnet, region: 'us-west-2' },
    { ...subnet, provenance: 'imported-from-terraform' }];
  const graph = {
    coverage: [{ region, unavailableTypes: ['subnet'], incompleteEdges: true }],
    warnings: ['Subnet inventory unavailable']
  };

  assert.deepEqual(reviewPlan(rows, { nodes }, 'prod', [region], graph), {
    unplanned: [rows[1]], unseen: [vpc], unverified: [subnet, legacy], local: [local]
  });
});

test('multi-region coverage requires a usable entry for each region', () => {
  const failed = liveImport('vpc-same', 'vpc', 'us-west-1');
  const wildcard = liveImport('vpc-same', 'vpc', 'us-west-2');
  const omitted = liveImport('vpc-same', 'vpc', 'us-east-1');
  const covered = liveImport('vpc-same', 'vpc', 'us-east-2');
  const nodes = [failed, wildcard, omitted, covered];
  const regions = nodes.map(node => node.region);
  const healthy = { region: covered.region, unavailableTypes: [] };
  const review = coverage => reviewPlan([], { nodes }, 'prod', regions, { coverage });

  assert.deepEqual(review([
    { region: failed.region, failed: true, unavailableTypes: [] },
    { region: wildcard.region, unavailableTypes: ['*'] }, healthy
  ]), { unplanned: [], unseen: [covered], unverified: [failed, wildcard, omitted], local: [] });
  assert.deepEqual(review([healthy]), {
    unplanned: [], unseen: [covered], unverified: [failed, wildcard, omitted], local: []
  });
});

test('edge-only incompleteness leaves unmatched resources in the unseen group', () => {
  const region = 'us-east-1';
  const nodes = [liveImport('vpc-missing', 'vpc'), liveImport('legacy')];
  const graph = {
    warnings: ['Some routes were unavailable'],
    coverage: [{ region, unavailableTypes: [], incompleteEdges: true }]
  };

  assert.deepEqual(reviewPlan([], { nodes }, 'prod', [region], graph), {
    unplanned: [], unseen: nodes, unverified: [], local: []
  });
});

test('legacy scan warnings make only unmatched imports unverified', () => {
  const region = 'us-east-1';
  const found = liveImport('vpc-found', 'vpc');
  const missing = liveImport('subnet-missing', 'subnet');
  const rows = [{ graphId: 'vpc-found', region }];
  const plan = { nodes: [found, missing] };

  assert.deepEqual(reviewPlan(rows, plan, 'prod', [region], { warnings: ['Inventory incomplete'] }), {
    unplanned: [], unseen: [], unverified: [missing], local: []
  });
  assert.deepEqual(reviewPlan(rows, plan, 'prod', [region], { warnings: [], coverage: [] }), {
    unplanned: [], unseen: [missing], unverified: [], local: []
  });
});

test('coverage search finds resources across all four groups without changing coverage totals', () => {
  const rows = Array.from({ length: 30 }, (_, index) => ({
    graphId: `us-east-1::ec2-i-${index}`, id: `i-${index}`, name: `Worker ${index}`, type: 'EC2 Instance', region: 'us-east-1'
  }));
  const unseen = { ...liveImport('vpc-vpc-1', 'vpc'), id: 'saved-vpc', name: 'Network', resourceId: 'vpc-1' };
  const unverified = { ...liveImport('subnet-subnet-1', 'subnet'), id: 'saved-subnet', name: 'Private network' };
  const local = { id: 'local', name: 'Cache', serviceKey: 'redis' };
  const coverage = reviewPlan(rows, { nodes: [unseen, unverified, local] }, 'prod', ['us-east-1'], {
    coverage: [{ region: 'us-east-1', unavailableTypes: ['subnet'] }]
  });
  const type = item => item.type || item.liveResourceType || (item.serviceKey === 'redis' ? 'Amazon ElastiCache' : '');
  assert.deepEqual(filterCoverageItems(coverage.unplanned, '  EC2   worker 29  ', type), [rows[29]]);
  assert.deepEqual(filterCoverageItems(coverage.unplanned, 'us-east-1::ec2-i-29', type), [rows[29]]);
  assert.deepEqual(filterCoverageItems(coverage.unseen, 'vpc-1 east-1', type), [unseen]);
  assert.deepEqual(filterCoverageItems(coverage.unseen, 'saved-vpc', type), [unseen]);
  assert.deepEqual(filterCoverageItems(coverage.unverified, 'subnet-subnet-1', type), [unverified]);
  assert.deepEqual(filterCoverageItems(coverage.local, 'ELASTICACHE cache', type), [local]);
  assert.deepEqual(filterCoverageItems(coverage.unplanned, 'worker west-2', type), []);
  assert.equal(filterCoverageItems(coverage.unplanned, '   ', type), coverage.unplanned);
  assert.equal(coverage.unplanned.length, 30);
  assert.equal(coverage.unseen.length, 1);
  assert.equal(coverage.unverified.length, 1);
  assert.equal(coverage.local.length, 1);
});

test('connection groups include isolated nodes and count each recorded edge once', () => {
  assert.deepEqual(connectionGroups(index), [
    { ids: ['a', 'b', 'c', 'd', 'e'], edges: 5 },
    { ids: ['x'], edges: 0 }
  ]);
  assert.deepEqual(connectionGroups(indexTopology({
    nodes: ['a', 'b'].map(id => ({ data: { id } })),
    edges: ['ba', 'ba', 'ab', 'bb', 'xa'].map(([source, target]) => ({ data: { source, target } }))
  })), [{ ids: ['a', 'b'], edges: 4 }]);
  assert.deepEqual(connectionGroups(new Map()), []);
});
