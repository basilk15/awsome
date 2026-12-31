// Exercise the packaged renderer and the real Rust process in an empty home.
// No shared profiles, network inventory or existing user snapshots are needed.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { _electron as electron } from 'playwright-core';
import { parseTopologyFile } from '../src/topologyFile.mjs';

const home = await mkdtemp(join(tmpdir(), 'awsome-smoke-'));
const executablePath = resolve(process.argv[2] || 'release/linux-unpacked/awsome');
const screenshots = process.env.AWSOME_SCREENSHOTS;
const errors = [];
let app;

try {
  app = await electron.launch({
    executablePath,
    args: ['--disable-gpu', '--disable-dev-shm-usage', '--ozone-platform=x11'],
    env: {
      ...process.env, HOME: home,
      XDG_CONFIG_HOME: join(home, 'config'), XDG_DATA_HOME: join(home, 'data'),
      XDG_CACHE_HOME: join(home, 'cache'), XDG_STATE_HOME: join(home, 'state'),
      AWS_CONFIG_FILE: join(home, 'empty'), AWS_SHARED_CREDENTIALS_FILE: join(home, 'empty'),
      AWS_EC2_METADATA_DISABLED: 'true'
    }
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const click = name => page.getByRole('button', { name, exact: true }).click();
  const text = label => page.getByText(label, { exact: true }).first().waitFor();
  const cards = page.locator('[data-planning-node]');
  const invoke = (command, args) => page.evaluate(([command, args]) =>
    window.awsomeDesktop.invoke(command, args), [command, args]);
  const capture = async name => {
    if (!screenshots) return;
    await mkdir(screenshots, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(1, 1);
    await page.screenshot({ path: join(screenshots, name + '.png'), animations: 'disabled' });
  };
  await page.getByRole('button', { name: 'Arrange layout' }).waitFor();
  assert.equal(page.url(), 'app://awsome/');
  assert.equal(await page.getByRole('alert').count(), 0);
  assert.deepEqual(await invoke('list_snapshots'), []);
  assert.ok((await invoke('list_profiles')).includes('default'));
  await capture('topology');
  await click('Plan from full scan');
  await cards.first().waitFor();
  assert.equal(await cards.count(), 11);
  await text('Saved locally');
  await click('Switch to dark theme');
  await page.reload();
  await click('Planner');
  await cards.first().waitFor();
  assert.equal(await cards.count(), 11);
  await page.getByRole('button', { name: 'Switch to light theme' }).waitFor();
  assert.equal(await page.getByLabel('Architecture name', { exact: true }).inputValue(), 'Web application');
  await click('Fit architecture to view');
  await capture('planner');
  console.log('PASS packaged app starts offline and restores all 11 services and the saved theme');

  const region = 'us-east-1';
  const vpc = { data: { id: 'vpc-demo', label: 'Test network', type: 'vpc', region, details: { CIDR: '10.0.0.0/16' } } };
  const subnet = { data: { id: 'subnet-demo', label: 'Test subnet', type: 'subnet', region, details: { CIDR: '10.0.1.0/24' } } };
  const link = { data: { id: 'edge-demo', source: vpc.data.id, target: subnet.data.id, label: 'contains' } };
  const source = { profile: 'offline-demo', region };
  const graph = { nodes: [vpc], edges: [], warnings: [], regions: [region] };
  const first = await invoke('save_snapshot', { ...source, graph });
  const firstFile = await invoke('load_snapshot', { id: first.id });
  assert.equal(parseTopologyFile(JSON.stringify(firstFile)).graph.nodes[0].data.label, 'Test network');
  const second = await invoke('save_snapshot', { ...source, graph: { ...graph, nodes: [vpc, subnet], edges: [link] } });
  assert.notEqual(first.id, second.id);
  assert.equal((await invoke('list_snapshots')).length, 2);
  await page.reload();
  await click('Scan history');
  await text('Last 2 scans');
  await click('Open scan');
  await text('Saved scan');
  await click('Scan history');
  await page.getByRole('dialog').getByRole('button', { name: 'Compare with canvas' }).click();
  await text('Changes between scans');
  await text('2 confirmed changes');
  assert.deepEqual(errors, []);
  console.log('PASS Electron and Rust save, reopen and compare isolated snapshots without AWS');
} finally {
  try { await app?.close(); }
  finally { await rm(home, { recursive: true, force: true }); }
}
