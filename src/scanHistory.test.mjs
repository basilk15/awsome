import assert from 'node:assert/strict';
import test from 'node:test';
import { historyCsv, scanSources } from './scanHistory.mjs';

const first = {
  id: 'old', profile: 'team', region: 'us-east-1, eu-west-1', capturedAt: '800', nodes: 37, edges: 17, warnings: 2
};
const next = { ...first, id: 'new', capturedAt: '2300', region: 'EU-WEST-1,us-east-1', warnings: 0 };

test('scan history orders by numeric time and groups only the same profile and region set', () => {
  const otherProfile = { ...first, id: 'third', profile: 'Team', capturedAt: '1200' };
  const otherScope = { ...first, id: 'fourth', region: 'eu-west-1', capturedAt: '3100' };
  const items = [first, otherProfile, otherScope, next];
  const groups = scanSources(items);
  assert.deepEqual(groups.map(group => group.items.map(item => item.id)), [['fourth'], ['new', 'old'], ['third']]);
  assert.deepEqual(groups[1].regions, ['eu-west-1', 'us-east-1']);
  assert.equal(items[0], first);
  assert.deepEqual(scanSources([]), []);
});

test('history CSV keeps warnings and exact timestamps while quoting spreadsheet fields', () => {
  const report = historyCsv([{ ...first, profile: '=SUM(1)' }, next]);
  assert.equal(report.trim().split('\r\n').length, 3);
  assert.ok(report.includes("\"'=SUM(1)\",\"us-east-1, eu-west-1\",\"1970-01-01T00:00:00.800Z\",\"37\",\"17\",\"2\""));
  assert.ok(report.includes('"1970-01-01T00:00:02.300Z","37","17","0"'));
});
