import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPlanningSvgArtifact,
  downloadPlanningPng,
  downloadPlanningSvgArtifact,
  escapeSvgText,
  renderPlanningArchitectureSvg,
  svgFilename
} from './canvasExport.mjs';

const catalog = [
  { key: 'ec2', name: 'Amazon EC2', color: '#ec7211' },
  { key: 's3', name: 'Amazon S3', color: '#569a31' }
];

const document = {
  name: 'Payments & orders',
  nodes: [
    { id: 'web', serviceKey: 'ec2', name: 'Web API', x: 40, y: 70, width: 180, height: 90 },
    { id: 'uploads', serviceKey: 's3', name: 'Uploads', x: 370, y: 210, width: 168, height: 84 }
  ],
  edges: [{ id: 'web-to-uploads', source: 'web', target: 'uploads', label: 'writes objects' }]
};

test('renders a standalone SVG with service names, catalog colors, and directed edges', () => {
  const svg = renderPlanningArchitectureSvg(document, catalog);

  assert.match(svg, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<svg /);
  assert.match(svg, /<title id="planning-export-title">Payments &amp; orders<\/title>/);
  assert.match(svg, /Amazon EC2/);
  assert.match(svg, /fill="#ec7211"/);
  assert.match(svg, /marker-end="url\(#planning-export-arrow\)"/);
  assert.match(svg, />writes objects<\/text>/);
  assert.match(svg, /viewBox="-\d+ -\d+ 640 400"/);
});

test('escapes untrusted names and labels as XML text instead of markup', () => {
  const malicious = {
    ...document,
    name: 'diagram <script>alert("x")</script>',
    nodes: [{ ...document.nodes[0], name: '<img src=x onerror=1> & "quote"' }, document.nodes[1]],
    edges: [{ ...document.edges[0], source: 'web', target: 'web' }, { id: 'safe-edge', source: 'web', target: 'uploads', label: '<script>bad</script> & "quoted"' }]
  };
  const svg = renderPlanningArchitectureSvg(malicious, catalog);

  assert.equal(svg.includes('<script>'), false);
  assert.match(svg, /&lt;img src=x onerror=1&gt; &amp; &quot;quote&quot;/);
  assert.match(svg, /&lt;script&gt;bad&lt;\/script&gt; &amp; &quot;quoted&quot;/);
  assert.equal(escapeSvgText(`<&>"'`), '&lt;&amp;&gt;&quot;&apos;');
});

test('exports XML 1.0 text when a planning name or label contains invalid characters', () => {
  const withControls = {
    ...document,
    name: 'Payments\u0000 & orders',
    nodes: [{ ...document.nodes[0], name: 'Web\u000b API 🚀' }, document.nodes[1]],
    edges: [{ ...document.edges[0], label: 'writes\ufffe objects' }]
  };
  const svg = renderPlanningArchitectureSvg(withControls, catalog);

  assert.doesNotMatch(svg, /[\u0000\u000b\ufffe]/u);
  assert.match(svg, />Payments\ufffd &amp; orders<\/title>/u);
  assert.match(svg, />Web\ufffd API 🚀<\/tspan>/u);
  assert.match(svg, />writes\ufffd objects<\/text>/u);
  assert.equal(escapeSvgText('🚀\ud800\t\r\n'), '🚀\ufffd\t\r\n');
});

test('excludes dangling or self-referential edges and uses a neutral fallback for unknown services', () => {
  const svg = renderPlanningArchitectureSvg({
    nodes: [...document.nodes, { id: 'unknown', serviceKey: 'not-a-service', name: 'Custom', x: 700, y: 0, width: 100, height: 80 }],
    edges: [
      ...document.edges,
      { id: 'missing', source: 'web', target: 'missing', label: 'ignored' },
      { id: 'self', source: 'web', target: 'web', label: 'ignored' }
    ]
  }, catalog);

  assert.match(svg, /Architecture diagram with 3 services and 1 directed connections\./);
  assert.match(svg, /fill="#5b6b82"/);
  assert.equal(svg.includes('ignored'), false);
});

test('creates a download-ready artifact and safely sanitizes browser filenames', () => {
  const artifact = createPlanningSvgArtifact(document, catalog, { filename: 'Payments: August / 2026' });
  assert.equal(artifact.filename, 'payments-august-2026.svg');
  assert.equal(artifact.mimeType, 'image/svg+xml;charset=utf-8');
  assert.match(artifact.svg, /<svg /);
  assert.equal(svgFilename('...'), '....svg');
});

test('uses browser APIs to trigger and later revoke an SVG download', () => {
  const calls = [];
  const browser = {
    Blob: class { constructor(parts, options) { this.parts = parts; this.options = options; } },
    URL: {
      createObjectURL(blob) { calls.push(['create', blob]); return 'blob:planning'; },
      revokeObjectURL(url) { calls.push(['revoke', url]); }
    },
    document: { createElement() { return { click() { calls.push(['click', this.href, this.download]); } }; } },
    setTimeout(callback, delay) { calls.push(['timer', delay]); callback(); }
  };
  const url = downloadPlanningSvgArtifact({ filename: 'architecture.svg', svg: '<svg/>', mimeType: 'image/svg+xml' }, browser);

  assert.equal(url, 'blob:planning');
  assert.deepEqual(calls.map(([type]) => type), ['create', 'click', 'timer', 'revoke']);
  assert.throws(() => downloadPlanningSvgArtifact({}, browser), /artifact/);
});

function pngBrowser({ decodeError, encode = true } = {}) {
  const draw = [];
  const downloads = [];
  const created = [];
  const revoked = [];
  const timers = [];
  const context = {
    measureText: (label) => ({ width: Array.from(label).length * 7 }),
    drawImage: (image) => draw.push([image.src, canvas.width, canvas.height])
  };
  const canvas = {
    getContext: () => context,
    toBlob(callback, type) {
      assert.equal(type, 'image/png');
      callback(encode ? new Blob([], { type }) : null);
    }
  };
  const browser = {
    Blob,
    Image: class { async decode() { if (decodeError) throw decodeError; } },
    URL: {
      createObjectURL(blob) {
        created.push(blob);
        return `blob:${created.length}`;
      },
      revokeObjectURL: (url) => revoked.push(url)
    },
    document: {
      createElement(tag) {
        if (tag === 'canvas') return canvas;
        assert.equal(tag, 'a');
        return { click() { downloads.push([this.href, this.download]); } };
      }
    },
    setTimeout: (callback) => timers.push(callback)
  };
  return { browser, draw, downloads, created, revoked, canvas, timers };
}

test('downloads a double-resolution PNG of the full diagram and releases both URLs', async () => {
  const { browser, draw, downloads, created, revoked, canvas, timers } = pngBrowser();
  await downloadPlanningPng({ ...document, name: 'Payments: August / 2026', viewport: { zoom: 2, pan: { x: -500, y: -800 } } }, catalog, browser);

  assert.deepEqual(draw, [['blob:1', 1280, 800]]);
  assert.equal(created[0].type, 'image/svg+xml;charset=utf-8');
  const svg = await created[0].text();
  assert.match(svg, /viewBox="-\d+ -\d+ 640 400" width="1280" height="800"/);
  assert.match(svg, />Web API<\/tspan>/);
  assert.match(svg, />Uploads<\/tspan>/);
  assert.match(svg, />writes objects<\/text>/);
  assert.equal(created[1].type, 'image/png');
  assert.deepEqual(downloads, [['blob:2', 'payments-august-2026.png']]);
  assert.deepEqual(revoked, ['blob:1']);
  assert.equal(canvas.width, 0);
  assert.equal(canvas.height, 0);
  assert.equal(timers.length, 1);
  timers[0]();
  assert.deepEqual(revoked, ['blob:1', 'blob:2']);
});

test('keeps long visible labels within the diagram and preserves the full SVG titles', () => {
  const name = 'ProductionTenantAuthorization'.repeat(4);
  const label = 'Writes to the tenant event log '.repeat(6).trim();
  const svg = renderPlanningArchitectureSvg({
    nodes: [
      { ...document.nodes[0], name, x: 0, y: 0, width: 126, height: 68 },
      { ...document.nodes[1], x: 220, y: 0, width: 126, height: 68 }
    ],
    edges: [{ ...document.edges[0], label }]
  }, catalog);

  assert.ok(svg.includes(`<title>${name} (Amazon EC2)</title>`));
  assert.ok(svg.includes(`<title>${label}</title>`));
  assert.match(svg, /<tspan x="18" y="42">ProductionTe<\/tspan><tspan x="18" y="58">nantAuthori…<\/tspan>/);
  assert.match(svg, /<text class="edge-label"[^>]*>Writes to t…<\/text>/);
});

test('measures replaced XML characters at their visible width', async () => {
  const { browser, canvas, created } = pngBrowser();
  canvas.getContext().measureText = (label) => ({ width: label.replace(/\u0000/g, '').length * 8 });
  await downloadPlanningPng({
    nodes: [{ ...document.nodes[0], name: `API${'\u0000'.repeat(40)}`, width: 126, height: 68 }]
  }, catalog, browser);

  const svg = await created[0].text();
  assert.match(svg, /y="112">API\ufffd{9}<\/tspan>/u);
  assert.match(svg, /y="128">\ufffd{11}…<\/tspan>/u);
});

test('scales wide and tall diagrams down proportionally before allocating the canvas', async () => {
  const plans = [
    { nodeSize: { width: 3000, height: 84 }, expected: [4096, 526] },
    { nodeSize: { width: 168, height: 3000 }, expected: [842, 4096] }
  ];
  for (const { nodeSize, expected } of plans) {
    const { browser, draw } = pngBrowser();
    await downloadPlanningPng({ nodes: [{ ...document.nodes[0], ...nodeSize, x: 0, y: 0 }] }, catalog, browser);
    assert.deepEqual(draw, [['blob:1', ...expected]]);
  }
});

test('reports decode and encoding failures without downloading or retaining the SVG', async () => {
  for (const [options, failure] of [
    [{ decodeError: new Error('Image decode failed') }, /decode failed/],
    [{ encode: false }, /encoded as PNG/]
  ]) {
    const { browser, downloads, created, revoked, canvas } = pngBrowser(options);
    await assert.rejects(downloadPlanningPng(document, catalog, browser), failure);
    assert.deepEqual(downloads, []);
    assert.equal(created.length, 1);
    assert.deepEqual(revoked, ['blob:1']);
    assert.equal(canvas.width, 0);
    assert.equal(canvas.height, 0);
  }
});
