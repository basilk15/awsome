// Run against the production web bundle with local example data only.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: false } });
const { port } = server.httpServer.address();
const url = 'http://127.0.0.1:' + port;
const errors = [];
let browser;

async function openPage(width, height, desktop = false) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  if (desktop) await page.addInitScript(mockDesktop);
  await page.goto(url);
  await page.getByRole('button', { name: 'Arrange layout' }).waitFor();
  return page;
}

function mockDesktop() {
  window.invocations = [];
  const graph = {
    regions: ['us-east-1'],
    nodes: Array.from({ length: 54 }, (_, i) => ({
      data: { id: 'ec2-i-' + i, label: 'App ' + i, type: 'ec2', region: 'us-east-1' }
    })),
    edges: []
  };
  const saved = { id: 'saved-id', profile: 'demo', capturedAt: 1700000000000, region: 'us-east-1', nodes: 54, edges: 0 };
  window.awsomeDesktop = { invoke: async (command, args) => {
    window.invocations.push(command);
    switch (command) {
      case 'list_profiles': return ['demo'];
      case 'list_regions': return ['us-east-1'];
      case 'list_snapshots': return [saved];
      case 'load_snapshot': return { ...saved, graph };
      case 'fetch_topology':
        if (args.profile === 'fail') throw new Error('Example scan failure');
        return graph;
      case 'save_snapshot': return { ...saved, id: 'updated-id', capturedAt: saved.capturedAt + 5000 };
      default: return {};
    }
  } };
}

function controls(page) {
  const button = name => page.getByRole('button', { name, exact: true });
  const click = name => button(name).click();
  const text = label => page.getByText(label, { exact: true }).first().waitFor();
  const download = async name => {
    const [file] = await Promise.all([page.waitForEvent('download'), click(name)]);
    assert.equal(await file.failure(), null);
    return readFile(await file.path());
  };
  const fits = async () => assert.equal(await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth && document.querySelector('main').scrollWidth <= innerWidth
  ), true, 'Workspace should fit the viewport width');
  return { click, button, text, download, fits };
}

async function topology() {
  const page = await openPage(1440, 900);
  const { click, text, download, button, fits } = controls(page);
  await fits();
  await click('Arrange layout');
  await click('Left to right');
  await click('Toggle minimap');
  const map = page.getByLabel(/Topology map/);
  await map.press('ArrowLeft');
  await click('Fit topology to view');
  await click('Expand canvas');
  await page.keyboard.press('Escape');
  await button('Expand canvas').waitFor();
  await click('Hide overview');
  await click('Show overview');
  await page.keyboard.press('/');
  await page.keyboard.type('medium ec2');
  await text('1 of 11 resources · 0 of 11 connections');
  await page.keyboard.press('Enter');
  await click('Pin');
  await click('Clear filters');
  await click('Close resource details');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search commands and resources' }).fill('queue worker');
  await page.keyboard.press('Enter');
  await text('t3.small');
  await click('Focus connections');
  await text('3 of 11 resources · 2 of 11 connections');
  await click('Clear filters');
  await click('Inventory');
  await page.getByRole('checkbox', { name: /Select API server/ }).check();
  await page.getByRole('checkbox', { name: /Select Queue worker/ }).check();
  await page.getByLabel('AWS resource inventory').getByRole('button', { name: 'Compare' }).click();
  await text('3 of 6 properties differ');
  await page.getByLabel('Differences only').check();
  assert.equal(await page.locator('tbody tr').count(), 3);
  const comparison = JSON.parse((await download('Export full comparison')).toString());
  assert.equal(comparison.properties.length, 6);
  await click('Trace a path');
  await text('2 relationships on this path');
  await click('Show path on canvas');
  await text('3 of 11 resources · 2 of 11 connections');
  await page.getByText('Export', { exact: true }).click();
  const csv = (await download('Filtered connections CSV')).toString();
  assert.equal(csv.trim().split('\r\n').length, 3);
  await page.getByText('Export', { exact: true }).click();
  const png = await download('Export filtered PNG');
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  await click('Clear filters');
  await click('Choose topology');
  await page.getByRole('button', { name: /Regional replicas/ }).click();
  await click('Analyze');
  await click('Connection groups');
  await page.getByRole('button', { name: /Virginia VPC and 5 more/ }).click();
  await text('6 of 12 resources · 6 of 12 connections');
  await click('Switch to dark theme');
  await page.reload();
  await button('Switch to light theme').waitFor();
  await page.close();
  console.log('PASS topology, navigation, filters, comparison, path, CSV, PNG and theme');
}

async function desktop() {
  const page = await openPage(1100, 720, true);
  const { click, text, fits } = controls(page);
  await fits();
  assert.equal(await page.evaluate(() => window.invocations.includes('list_regions')), false);
  await click('Scan sources');
  await text('1 selected region · 1 enabled regions available');
  await page.locator('summary').filter({ hasText: 'Saved scans' }).click();
  await click('Open saved scan');
  await text('Saved scan');
  await click('Inventory');
  await click('Next');
  await text('51–54 of 54 resources');
  await click('Scan sources');
  await page.getByLabel('AWS profile', { exact: true }).fill('fail');
  await click('Scan AWS');
  await text('Showing a previous snapshot');
  await page.getByLabel('AWS profile', { exact: true }).fill('demo');
  await page.getByLabel('Primary region').fill('us-east-1');
  await click('Scan AWS');
  await text('AWS scan');
  await page.getByText(/Topology loaded successfully/).waitFor();
  await fits();
  await page.close();
  console.log('PASS desktop bridge fixture, saved scans, pagination, failed refresh and recovery');
}

try {
  browser = await chromium.launch(process.env.AWSOME_CHROMIUM
    ? { executablePath: process.env.AWSOME_CHROMIUM } : { channel: 'chrome' });
  await topology();
  await desktop();
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
  if (errors.length) console.error(errors);
}
