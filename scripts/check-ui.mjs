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
  const earlier = { ...saved, id: 'earlier', capturedAt: 1699700000000, nodes: 45, warnings: 1 };
  const other = { ...saved, id: 'other', profile: 'archive', region: 'eu-west-1', capturedAt: 1699000000000 };
  window.awsomeDesktop = { invoke: async (command, args) => {
    window.invocations.push(command);
    switch (command) {
      case 'list_profiles': return ['demo'];
      case 'list_regions': return ['us-east-1'];
      case 'list_snapshots': return [saved, earlier, other];
      case 'load_snapshot': return args.id === 'earlier'
        ? { ...earlier, graph: { ...graph, nodes: graph.nodes.slice(0, 45), warnings: ['Example warning'] } }
        : { ...saved, graph };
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
  const resource = JSON.parse((await download('Export resource JSON')).toString());
  assert.equal(resource.resource.resourceId, 'sample-api');
  assert.equal(resource.connections.length, 2, 'Resource export includes connections hidden by the filter');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async value => { window.copied = value; } } });
  });
  await click('Copy resource ID');
  assert.equal(await page.evaluate(() => window.copied), 'sample-api');
  await click('Clear filters');
  await page.getByLabel('Visible connections').getByRole('button', { name: /App access/ }).click();
  await page.getByRole('heading', { name: 'App access' }).waitFor();
  await click('Previous resource');
  await text('t3.medium');
  await click('Next resource');
  await page.getByRole('heading', { name: 'App access' }).waitFor();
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
  await page.getByText('Export', { exact: true }).click();
  const mermaid = (await download('Filtered Mermaid')).toString();
  assert.match(mermaid, /title: Filtered sample topology/);
  assert.equal(mermaid.match(/ -->/g).length, 2);
  assert.doesNotMatch(mermaid, /Production VPC|sample-network|awsome-sample/);
  await page.getByText('Export', { exact: true }).click();
  const topology = await download('Filtered topology JSON');
  const saved = JSON.parse(topology.toString());
  assert.equal(saved.graph.nodes.length, 3);
  assert.equal(saved.view.pins.length, 1);
  assert.equal(saved.view.layout, 'horizontal');
  await click('Clear filters');
  // Keep Playwright's native picker interception active between the
  // mouse-opened picker and the keyboard shortcut.
  let pickerCount = 0;
  page.on('filechooser', () => pickerCount++);
  await page.getByRole('button', { name: /^Choose topology/ }).click();
  const [fileChooser] = await Promise.all([page.waitForEvent('filechooser'), click('Open topology JSON')]);
  await fileChooser.setFiles({ name: 'filtered.json', mimeType: 'application/json', buffer: topology });
  await text('Sample file');
  await text('Filtered topology file');
  await page.getByText('Export', { exact: true }).click();
  const reopened = JSON.parse((await download('Filtered topology JSON')).toString());
  assert.deepEqual(reopened.view, saved.view);
  assert.deepEqual(reopened.graph.nodes, saved.graph.nodes);
  const [badFile] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Control+o')]);
  await badFile.setFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await text('Could not open topology. This file is not valid JSON.');
  assert.equal(pickerCount, 2);
  await click('Dismiss error');
  await text('Filtered topology file');
  await page.getByRole('button', { name: /^Choose topology/ }).click();
  await page.getByRole('button', { name: /Regional replicas/ }).click();
  await click('Analyze');
  await click('Connection groups');
  await page.getByRole('button', { name: /Virginia VPC and 5 more/ }).click();
  await text('6 of 12 resources · 6 of 12 connections');
  await click('Analyze');
  await click('Simulate removal');
  await text('No single removal disconnects other resources from Virginia VPC.');
  const ranking = (await download('Download ranking')).toString();
  assert.match(ranking, /Connected resources tested: 5/);
  assert.doesNotMatch(ranking, /Ireland/);
  await click('Switch to dark theme');
  await page.reload();
  await button('Switch to light theme').waitFor();
  await page.close();
  console.log('PASS topology, navigation, filters, comparison, path, CSV, PNG and theme');
}

async function alternateTraces() {
  const page = await openPage(1366, 850);
  const { click, button, text, download, fits } = controls(page);
  await click('Analyze');
  const start = page.getByLabel('Starting resource');
  const end = page.getByLabel('Destination');
  const excluded = page.getByRole('group', { name: 'Excluded from trace' });
  await start.selectOption('ec2-sample-api');
  await end.selectOption('ec2-sample-worker');
  const original = await download('Download trace');
  assert.match(original.toString(), /2\. App subnet/);
  assert.equal(await page.getByRole('button', { name: /^Exclude .* from trace$/ }).count(), 1);
  await button('Exclude App subnet from trace').press('Enter');
  await text('Same length as the original path');
  await page.locator('h3:focus').waitFor();
  const alternate = (await download('Download trace')).toString();
  assert.match(alternate, /Excluded: App subnet/);
  assert.match(alternate, /2\. App access/);
  await click('Show path on canvas');
  await text('Path with exclusions');
  await page.getByText('Export', { exact: true }).click();
  const { graph } = JSON.parse((await download('Filtered topology JSON')).toString());
  assert.deepEqual(graph.nodes.map(node => node.data.label).sort(), ['API server', 'App access', 'Queue worker']);
  assert.deepEqual(graph.edges.map(edge => edge.data.target), ['sg-sample-app-sg', 'sg-sample-app-sg']);
  await click('Analyze');
  await excluded.waitFor();
  await click('Swap resources');
  await click('Exclude App access from trace');
  await text('No path found with these exclusions.');
  for (const action of ['Show path on canvas', 'Open path in planner', 'Download trace']) {
    assert.equal(await button(action).count(), 0);
  }
  await click('Include App subnet again');
  await button('Exclude App subnet from trace').waitFor();
  await click('Exclude App subnet from trace');
  await click('Clear exclusions');
  await click('Swap resources');
  assert.deepEqual(await download('Download trace'), original);
  await click('Exclude App subnet from trace');
  await page.getByLabel('Follow edge direction only').check();
  await text('No matching path in this scan.');
  await page.getByLabel('Follow edge direction only').uncheck();
  await click('Open path in planner');
  await page.locator('summary').filter({ hasText: /^File/ }).click();
  const plan = JSON.parse((await download('Export JSON')).toString());
  assert.deepEqual(plan.nodes.map(node => node.liveNodeId).sort(), graph.nodes.map(node => node.data.id).sort());
  assert.equal(plan.edges.length, 2);
  await click('Topology');
  await click('Canvas');

  // A longer directed alternative through a resource with the same name and ID.
  const region = 'us-east-1';
  const nodes = [...'abcde'].map(id => ({
    data: { id: 'ec2-' + id, type: 'ec2', label: 'Worker', resourceId: 'shared', region }
  }));
  const edges = ['ab', 'be', 'ac', 'cd', 'de'].map(([from, to]) => ({
    data: { id: from + to, source: 'ec2-' + from, target: 'ec2-' + to }
  }));
  const scan = { version: 1, id: 'trace', region, profile: 'demo', capturedAt: 1700000000000,
    graph: { nodes, edges, regions: [region], warnings: [], coverage: [{ region, incompleteEdges: true }] } };
  await page.getByLabel('Open topology file').setInputFiles({
    name: 'trace.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(scan))
  });
  await text('Topology file');
  await click('Analyze');
  await start.selectOption('ec2-a');
  await end.selectOption('ec2-e');
  await page.getByLabel('Follow edge direction only').check();
  await click('Switch to dark theme');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: /Exclude Worker .*ec2-b from trace/ }).press('Enter');
  await text('1 more than the original path');
  await text('Missing connections can change these results.');
  const report = (await download('Download trace')).toString();
  assert.match(report, /incomplete inventory/);
  assert.deepEqual([...report.matchAll(/Graph ID: (\S+)/g)].map(match => match[1]), ['ec2-b', 'ec2-a', 'ec2-c', 'ec2-d', 'ec2-e']);
  assert.equal(await excluded.evaluate(el => el.parentElement.scrollWidth <= el.parentElement.clientWidth), true);
  await fits();
  await end.selectOption('ec2-b');
  await text('1 relationship on this path');
  assert.equal(await excluded.count(), 0);
  assert.equal(await page.getByRole('button', { name: /^Exclude .* from trace$/ }).count(), 0);
  await page.close();
  console.log('PASS alternate traces, exclusions, restoration, canvas, planner, duplicate identities and partial inventory');
}

async function removalRanking() {
  const page = await openPage(1366, 850);
  const { click, text, download, fits } = controls(page);
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search commands and resources' }).fill('Simulate removal');
  await page.keyboard.press('Enter');
  const panel = page.getByRole('region', { name: 'Removal impact' });
  const rows = panel.getByRole('listitem');
  await panel.waitFor();
  assert.equal(await rows.count(), 5);
  assert.match(await rows.first().textContent(), /App subnet.*3 disconnected/);
  const report = (await download('Download ranking')).toString();
  assert.match(report, /Connected resources tested: 10/);
  assert.equal(report.match(/Disconnected resources: 0/g).length, 5);
  await page.getByLabel('Filter resource choices').fill('orders');
  await rows.first().getByRole('button').press('Enter');
  const result = page.getByRole('heading', { name: '3 disconnected · 6 still connected' });
  await result.waitFor();
  await page.waitForFunction(() => document.activeElement.tagName === 'H3');
  assert.equal(await page.getByLabel('Resource to remove').inputValue(), 'subnet-sample-app');
  assert.match((await download('Download simulation')).toString(), /Removed resource: App subnet/);
  await click('Show disconnected resources');
  await text('3 of 11 resources · 2 of 11 connections');
  await click('Analyze');
  assert.equal(await panel.locator('[aria-current=true]').count(), 1);
  await click('Swap resources');
  await text('6 disconnected · 3 still connected');
  assert.match((await download('Download ranking')).toString(), /Anchor resource: App subnet/);
  await click('Canvas');
  await click('Clear filters');

  // A long chain, duplicate names, and an isolated resource in a partial inventory.
  const region = 'us-east-1';
  const nodes = Array.from({ length: 30 }, (_, i) => ({
    data: { id: 'ec2-' + i, type: 'ec2', label: 'Worker', resourceId: 'shared', region }
  }));
  const edges = nodes.slice(1, -1).map(({ data }, i) => ({
    data: { id: 'link-' + i, source: nodes[i].data.id, target: data.id }
  }));
  const scan = { version: 1, id: 'test', region, profile: 'example', capturedAt: 1700000000000,
    graph: { nodes, edges, regions: [region], warnings: [], coverage: [{ region, incompleteEdges: true }] } };
  await page.getByLabel('Open topology file').setInputFiles({
    name: 'chain.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(scan))
  });
  await text('Topology file');
  await click('Analyze');
  await click('Simulate removal');
  const anchor = page.getByLabel('Anchor resource');
  await anchor.selectOption('ec2-0');
  await text('Missing connections can change these results.');
  assert.equal(await rows.count(), 25);
  const full = (await download('Download ranking')).toString();
  assert.match(full, /incomplete inventory/);
  assert.match(full, /Graph ID: ec2-28\n   Disconnected resources: 0/);
  assert.doesNotMatch(full, /ec2-29/);
  await click('Switch to dark theme');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: 'Show more removals' }).press('Enter');
  await rows.nth(25).locator('button:focus').waitFor();
  assert.equal(await rows.count(), 27);
  assert.equal(await panel.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await rows.last().getByRole('button', { name: /ec2-27/ }).click();
  await text('1 disconnected · 26 still connected');
  await anchor.selectOption('ec2-29');
  await text('Worker has no recorded connections to other resources.');
  assert.equal(await rows.count(), 0);
  await fits();
  await page.close();
  console.log('PASS removal ranking, keyboard simulation, canvas, full report, partial inventory and narrow screens');
}

async function layoutHistory() {
  const page = await openPage(1440, 900);
  const { click, download, button } = controls(page);
  const capture = async () => {
    await page.getByText('Export', { exact: true }).click();
    return JSON.parse((await download('Topology JSON')).toString());
  };
  await click('Fit topology to view');
  const original = await capture();
  const zoom = button('Zoom in').locator('..').locator('span');
  const initialZoom = await zoom.textContent();
  await page.setViewportSize({ width: 1100, height: 710 });
  await page.waitForFunction(({ value }) => document.querySelector('[aria-label="Zoom in"]').parentNode
    .querySelector('span').textContent !== value, { value: initialZoom });
  await click('Zoom in');
  const manualZoom = await zoom.textContent();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await zoom.textContent(), manualZoom, 'Resizing preserves a manual zoom level');
  await click('Fit topology to view');
  // The sample's root VPC is the centered card in the first row.
  const box = await page.getByTitle('Drag empty canvas space to move around the topology').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 80);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 94, box.y + 110, { steps: 8 });
  await page.mouse.up();
  const moved = await capture();
  assert.notDeepEqual(moved.graph.nodes[0].position, original.graph.nodes[0].position);
  await click('Arrange layout');
  await click('Compact grid');
  const grid = await capture();
  assert.equal(grid.view.layout, 'grid');
  await page.keyboard.press('Control+z');
  assert.deepEqual(await capture(), moved);
  await click('Arrange layout');
  await click('Undo layout change');
  assert.deepEqual(await capture(), original);
  await page.keyboard.press('Control+Shift+z');
  assert.deepEqual(await capture(), moved);
  await click('Switch to dark theme');
  await button('Arrange layout').waitFor();
  await click('Arrange layout');
  await click('Redo layout change');
  assert.deepEqual(await capture(), grid);
  await page.getByRole('button', { name: /^Choose topology/ }).click();
  await page.getByRole('button', { name: /Load-balanced API/ }).click();
  await click('Arrange layout');
  assert.equal(await button('Undo layout change').isDisabled(), true);
  await page.close();
  console.log('PASS topology drag, layout history, theme switching and per-graph reset');
}

async function plannerResize() {
  const page = await openPage(1440, 900);
  const { click, button } = controls(page);
  await click('Plan from full scan');
  const cards = page.locator('[data-planning-node]');
  await cards.first().waitFor();
  assert.equal(await cards.count(), 11);
  const waitForFit = () => page.waitForFunction(() => {
    const nodes = Array.from(document.querySelectorAll('[data-planning-node]'));
    const viewport = nodes[0].parentElement.parentElement.getBoundingClientRect();
    return nodes.every(node => {
      const rect = node.getBoundingClientRect();
      return rect.left >= viewport.left && rect.top >= viewport.top
        && rect.right <= viewport.right && rect.bottom <= viewport.bottom;
    });
  });
  const zoom = button('Zoom in').locator('..').locator('span');
  await waitForFit();
  const initialZoom = await zoom.textContent();
  await page.setViewportSize({ width: 1100, height: 720 });
  await waitForFit();
  assert.notEqual(await zoom.textContent(), initialZoom);
  await click('Toggle service library');
  await click('Toggle architecture details');
  await click('Fit architecture to view');
  await waitForFit();
  await click('Toggle service library');
  await click('Toggle architecture details');
  await waitForFit();
  await click('Zoom in');
  const manualZoom = await zoom.textContent();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await zoom.textContent(), manualZoom);
  await page.close();
  console.log('PASS fitted plans adapt to window and panel resizing while manual zoom stays fixed');
}

async function planning() {
  const page = await openPage(1440, 900);
  const { click, button, text, download, fits } = controls(page);
  const file = () => page.locator('summary').filter({ hasText: /^File/ }).click();
  const cards = page.locator('[data-planning-node]');
  const note = 'Use private endpoints & review <requests> | design';
  await click('Planner');
  await click('Favorite Amazon EC2');
  await page.getByLabel('Service category').selectOption('Favorites');
  assert.equal(await page.getByRole('button', { name: /^Favorite / }).count(), 1);
  await click('Browse all 9 templates');
  const gallery = page.getByRole('dialog', { name: 'Architecture templates' });
  await gallery.getByLabel('Search templates').fill('dynamo lambda');
  await gallery.getByRole('button', { name: /^Serverless API/ }).click();
  await gallery.waitFor({ state: 'hidden' });
  await fits();
  assert.equal(await cards.count(), 3);
  const api = button('HTTP API architecture node');
  const handler = button('Request handler architecture node');
  await api.click();
  await handler.click({ modifiers: ['Shift'] });
  await text('2 services selected');
  await click('Arrange in a column');
  assert.equal(await cards.nth(0).evaluate(n => n.style.left), await cards.nth(1).evaluate(n => n.style.left));
  await click('Undo');
  await click('Duplicate group');
  assert.equal(await cards.count(), 5);
  await file();
  const copied = JSON.parse((await download('Export JSON')).toString());
  assert.equal(copied.edges.length, 3);
  assert.ok(copied.nodes.slice(3).every(node => node.name.endsWith('(copy)')));
  await click('Undo');
  assert.equal(await cards.count(), 3);
  await click('Redo');
  assert.equal(await cards.count(), 5);
  await page.keyboard.press('Control+z');
  assert.equal(await cards.count(), 3);
  await click('Fit architecture to view');
  await api.click();
  const initial = await cards.first().evaluate(n => parseFloat(n.style.left));
  await page.keyboard.press('Shift+ArrowRight');
  assert.equal(await cards.first().evaluate(n => parseFloat(n.style.left)), initial + 20);
  await page.keyboard.press('Control+z');
  await page.getByLabel('Service notes').fill(note);
  await text('Saved locally');
  await page.reload();
  await click('Planner');
  assert.equal(await button('Favorite Amazon EC2').getAttribute('aria-pressed'), 'true');
  await click('Find in plan');
  await page.getByLabel('Find a service in this architecture').fill('endpoints');
  await page.keyboard.press('Enter');
  assert.equal(await page.getByLabel('Service notes').inputValue(), note);
  await file();
  const saved = JSON.parse((await download('Export JSON')).toString());
  assert.equal(saved.nodes[0].note, note);
  assert.equal(saved.edges.length, 2);
  await file();
  const svg = (await download('Export SVG')).toString();
  assert.ok(svg.includes('HTTP API') && svg.includes('data:image/svg+xml') && !svg.includes(note));
  await file();
  const markdown = (await download('Export Markdown')).toString();
  assert.ok(markdown.includes('Use private endpoints &amp; review &lt;requests&gt; &#124; design'));
  await file();
  const mermaid = (await download('Export Mermaid')).toString();
  assert.ok(mermaid.startsWith('flowchart LR') && markdown.includes(mermaid));
  assert.equal(mermaid.match(/ -->/g).length, 2);
  assert.doesNotMatch(mermaid, /private endpoints/);
  await file();
  const png = await download('Export PNG');
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.ok(png.readUInt32BE(16) <= 4096 && png.readUInt32BE(20) <= 4096);
  await click('Fit architecture to view');
  await api.click();
  const first = await api.boundingBox();
  const second = await handler.boundingBox();
  await page.keyboard.down('Shift');
  await page.mouse.move(first.x - 8, first.y - 8);
  await page.mouse.down();
  await page.mouse.move(second.x + 40, second.y + 40, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await text('2 services selected');
  await click('Remove selected');
  assert.equal(await cards.count(), 1);
  await click('Undo');
  assert.equal(await cards.count(), 3);
  await page.locator('input[accept*="awsome.json"]').setInputFiles({
    name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{broken')
  });
  await page.getByRole('alert').waitFor();
  assert.equal(await cards.count(), 3, 'Failed imports must keep the active architecture');
  await page.close();
  console.log('PASS templates, favorites, keyboard, multi-select, group history, notes, local saves and five export formats');
}

async function shortcuts() {
  const page = await openPage(990, 760);
  const { click, button, fits } = controls(page);
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await fits();
  await page.keyboard.press('Shift+Slash');
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await page.keyboard.press('/');
  await page.keyboard.press('Shift+Slash');
  assert.equal(await page.getByLabel('Search live topology resources').inputValue(), '?');
  assert.equal(await dialog.count(), 0);
  await page.keyboard.press('Escape');
  await click('Planner');
  await button('Connect').waitFor();
  await page.keyboard.press('c');
  assert.equal(await button('Connect').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('v');
  assert.equal(await button('Select').getAttribute('aria-pressed'), 'true');
  const search = page.getByLabel('Search AWS services');
  await search.pressSequentially('vpc?0');
  assert.equal(await search.inputValue(), 'vpc?0');
  assert.equal(await dialog.count(), 0);
  assert.equal(await button('Select').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search commands and resources' }).fill('keyboard shortcuts');
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  await page.setViewportSize({ width: 360, height: 740 });
  assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await click('Close shortcuts');
  await fits();
  await page.close();
  console.log('PASS shortcut guide, planner tools, text input isolation and narrow screens');
}

async function transfer() {
  const page = await openPage(1380, 820);
  const { click, button, text, download } = controls(page);
  const cards = page.locator('[data-planning-node]');
  const file = () => page.locator('summary').filter({ hasText: /^File/ }).click();
  await click('Planner');
  await click('Browse all 9 templates');
  await page.getByRole('dialog').getByRole('button', { name: /^Serverless API/ }).click();
  const api = button('HTTP API architecture node');
  const data = button('App data architecture node');
  // Clicking a connector should expose and select the source's label field.
  await api.hover();
  // SVG does not include stroke width in a horizontal path's bounding box.
  const line = await page.locator('[data-planning-connection]').first().boundingBox();
  await page.mouse.click(line.x + line.width / 2, line.y + line.height / 2);
  const originalLabel = page.getByLabel('Connection label with Request handler');
  await originalLabel.waitFor();
  await page.waitForFunction(() => document.activeElement.hasAttribute('data-connection-id'));
  await originalLabel.fill('Draft');
  await originalLabel.press('Escape');
  assert.equal(await originalLabel.inputValue(), 'Invokes');
  await originalLabel.fill('HTTP request');
  await originalLabel.press('Enter');
  await page.locator('foreignObject').getByText('HTTP request').waitFor();
  await click('Reverse connection with Request handler');
  await button('From Request handler').waitFor();
  await click('Undo');
  await button('To Request handler').waitFor();
  await click('Connect');
  await api.click();
  await data.click();
  await page.keyboard.press('Escape');
  const label = page.getByLabel('Connection label with App data', { exact: true });
  await label.fill('Stores events');
  await label.blur();
  await page.getByLabel('Service notes').fill('Handle backpressure');
  await api.click();
  await data.click({ modifiers: ['Shift'] });
  await text('2 services selected');
  await page.keyboard.press('Control+c');
  await text('Copied 2 services. Paste in any plan with Ctrl+V.');
  await click('New architecture');
  await text('New architecture created and saved locally.');
  assert.equal(await cards.count(), 0);
  await page.keyboard.press('Control+v');
  await text('2 services selected');
  assert.equal(await cards.count(), 2);
  await file();
  const copied = JSON.parse((await download('Export JSON')).toString());
  assert.equal(copied.nodes[0].note, 'Handle backpressure');
  assert.equal(copied.edges.length, 1);
  assert.equal(copied.edges[0].label, 'Stores events');
  assert.equal(copied.edges[0].source, copied.nodes[0].id);
  assert.equal(copied.edges[0].target, copied.nodes[1].id);
  await click('Undo');
  assert.equal(await cards.count(), 0);
  await click('Redo');
  assert.equal(await cards.count(), 2);
  await click('Topology');
  await click('Planner');
  await file();
  await click('Paste 2 services');
  assert.equal(await cards.count(), 4);
  await click('Undo');
  await click('Fit architecture to view');
  await click('Connect');
  await data.dragTo(api);
  await page.keyboard.press('Escape');
  await file();
  const withReturn = JSON.parse((await download('Export JSON')).toString());
  assert.equal(withReturn.edges.length, 2, 'Drag to connect adds a reverse link');
  const arrows = await page.locator('g:has(> [data-planning-connection]) > line').evaluateAll(lines => lines.map(line => line.getAttribute('y1')));
  assert.notEqual(arrows[0], arrows[1], 'Two directions have distinct paths');
  await page.reload();
  await click('Planner');
  await file();
  assert.equal(await button('Paste 2 services').count(), 0, 'The clipboard is ephemeral');
  await page.close();
  console.log('PASS click and drag connections, cross-plan paste, internal links, undo and clipboard lifetime');
}

async function terraform() {
  const page = await openPage(1280, 800);
  const { click, text, download, fits } = controls(page);
  const cards = page.locator('[data-planning-node]');
  const provider = { mode: 'managed', provider_name: 'registry.terraform.io/hashicorp/aws' };
  const proposed = [
    { ...provider, address: 'aws_vpc.main', type: 'aws_vpc', name: 'main', values: { id: 'demo-id' } },
    { ...provider, address: 'aws_subnet.public', type: 'aws_subnet', name: 'public',
      values: { vpc_id: 'demo-id', tags: { Example: 'private-value' } } }
  ];
  const plan = {
    format_version: '1.2', terraform_version: '1.9.5', planned_values: { root_module: { resources: proposed } },
    resource_changes: proposed.map(({ address }, i) => ({ ...provider, address,
      change: { actions: i ? ['create'] : ['update'], after: { password: 'private-value' } } }))
  };
  await click('Planner');
  const input = page.locator('input[accept*="awsome.json"]');
  const upload = () => input.setInputFiles({ name: 'sample.tfplan.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(plan)) });
  await upload();
  await text('Review Terraform plan');
  await fits();
  await page.getByLabel('Filter by resource address').fill('subnet');
  await text('1 of 2 changes match.');
  const summary = (await download('Export change summary')).toString();
  assert.doesNotMatch(summary, /private-value|demo-id/);
  assert.deepEqual(JSON.parse(summary).changes.update, ['aws_vpc.main']);
  await click('Cancel');
  assert.equal(await cards.count(), 0);
  await upload();
  await click('Import architecture');
  await cards.first().waitFor();
  assert.equal(await cards.count(), 2);
  assert.equal(await page.getByLabel('Architecture name', { exact: true }).inputValue(), 'Terraform · sample');
  await page.locator('summary').filter({ hasText: /^File/ }).click();
  const saved = (await download('Export JSON')).toString();
  assert.equal(JSON.parse(saved).edges.length, 1);
  assert.doesNotMatch(saved, /private-value|demo-id/);
  assert.ok(await page.evaluate(() => !JSON.stringify(localStorage).includes('private-value')));
  await page.close();
  console.log('PASS Terraform review, filtered change report, cancel and import without raw plan values');
}

async function savedFilters() {
  const page = await openPage(1180, 740);
  const { click, text, fits } = controls(page);
  const modal = page.getByRole('dialog', { name: 'Filter resources' });
  await page.keyboard.press('Control+Shift+f');
  await modal.getByLabel('Filter query').fill('links:>=2 -name:worker');
  await modal.getByRole('button', { name: /EC2 Instance/ }).click();
  await text('1 of 11 resources');
  await click('Save view');
  await modal.getByLabel('View name').fill('Connected instances');
  await click('Save and apply');
  await text('1 of 11 resources · 0 of 11 connections');
  await page.reload();
  await page.getByRole('button', { name: /^Choose topology/ }).click();
  await page.getByRole('button', { name: /Regional replicas/ }).click();
  await text('2 regions');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search commands and resources' }).fill('Connected instances');
  await page.keyboard.press('Enter');
  await text('2 of 12 resources · 0 of 12 connections');
  await click('us-east-1 · 6');
  await text('1 of 12 resources · 0 of 12 connections');
  await click('eu-west-1 · 6');
  await text('2 of 12 resources · 0 of 12 connections');
  await click('Filters and saved views');
  await modal.getByLabel('Filter query').fill('name:missing');
  await text('0 of 12 resources');
  await page.keyboard.press('Escape');
  await text('2 of 12 resources · 0 of 12 connections');
  await click('Clear filters');
  await click('Filters and saved views');
  await modal.getByRole('button', { name: /Saved views/ }).click();
  await click('Apply view Connected instances');
  await text('2 of 12 resources · 0 of 12 connections');
  await click('Filters and saved views');
  await modal.getByRole('button', { name: /Saved views/ }).click();
  await click('Delete view Connected instances');
  await click('Delete view');
  await text('No saved views yet');
  await click('Close filters');
  await fits();
  await page.close();
  console.log('PASS saved views, multi-region filters, preview, quick actions and deletion');
}

async function history() {
  const page = await openPage(1280, 800, true);
  const { click, text, download } = controls(page);
  await click('Scan history');
  const dialog = page.getByRole('dialog', { name: 'Scan history' });
  await text('Last 2 scans');
  assert.equal(await dialog.locator('tbody tr').count(), 2);
  await dialog.getByLabel('Profile and regions').selectOption('1');
  await text('1 saved scan');
  await dialog.getByLabel('Profile and regions').selectOption('0');
  await dialog.getByRole('button', { name: 'Connections', exact: true }).click();
  const csv = (await download('History CSV')).toString();
  assert.equal(csv.trim().split('\r\n').length, 3);
  assert.ok(!csv.includes('archive'));
  await click('Open scan');
  await text('Saved scan');
  await click('Scan history');
  await dialog.getByRole('button', { name: 'Compare with canvas' }).click();
  await text('Changes between scans');
  assert.equal(await page.evaluate(() => window.invocations.includes('list_regions')), false);
  assert.equal(await page.evaluate(() => window.invocations.includes('fetch_topology')), false);
  await page.close();
  console.log('PASS offline scan history, source separation, history CSV, open and compare');
}

async function desktop() {
  const page = await openPage(1100, 720, true);
  const { click, text, fits } = controls(page);
  await fits();
  assert.equal(await page.evaluate(() => window.invocations.includes('list_regions')), false);
  await click('Scan sources');
  await text('1 selected region · 1 enabled region available');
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
  await alternateTraces();
  await removalRanking();
  await layoutHistory();
  await plannerResize();
  await planning();
  await shortcuts();
  await transfer();
  await terraform();
  await savedFilters();
  await history();
  await desktop();
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
  if (errors.length) console.error(errors);
}
