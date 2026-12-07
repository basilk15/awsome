const DEFAULT_NODE_WIDTH = 168;
const DEFAULT_NODE_HEIGHT = 84;
const DEFAULT_NODE_COLOR = '#5b6b82';
const DEFAULT_BACKGROUND = '#f8fafc';
const DEFAULT_PADDING = 56;
const DEFAULT_MIN_WIDTH = 640;
const DEFAULT_MIN_HEIGHT = 400;
const SVG_MIME_TYPE = 'image/svg+xml;charset=utf-8';
const PNG_MIME_TYPE = 'image/png';
const MAX_PNG_DIMENSION = 4096;
const SERVICE_FONT = '600 11px system-ui,sans-serif';
const NODE_FONT = '600 14px system-ui,sans-serif';
const EDGE_FONT = '500 12px system-ui,sans-serif';
const labelSegments = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function finiteNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function text(value, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function number(value) {
  return Number(value.toFixed(2)).toString();
}

function isSafeColor(value) {
  return typeof value === 'string'
    && /^(?:#[0-9a-f]{3,8}|(?:rgb|hsl)a?\([0-9.%\s,]+\))$/i.test(value.trim());
}

function safeColor(value, fallback) {
  return isSafeColor(value) ? value.trim() : fallback;
}

function serviceLookup(serviceCatalog) {
  const services = new Map();
  if (!Array.isArray(serviceCatalog)) return services;

  for (const service of serviceCatalog) {
    const key = text(service?.key).toLowerCase();
    if (key) services.set(key, service);
  }
  return services;
}

function normalizedNodes(document, services) {
  const seenIds = new Set();
  return (Array.isArray(document?.nodes) ? document.nodes : []).flatMap((node, index) => {
    const id = text(node?.id);
    if (!id || seenIds.has(id)) return [];
    seenIds.add(id);

    const serviceKey = text(node.serviceKey).toLowerCase();
    const service = services.get(serviceKey);
    return [{
      id,
      x: finiteNumber(node.x, 0),
      y: finiteNumber(node.y, 0),
      width: Math.max(1, finiteNumber(node.width, DEFAULT_NODE_WIDTH)),
      height: Math.max(1, finiteNumber(node.height, DEFAULT_NODE_HEIGHT)),
      name: text(node.name, id),
      serviceName: text(service?.name, text(node.serviceKey, 'AWS service')),
      color: safeColor(service?.color, DEFAULT_NODE_COLOR),
      index
    }];
  });
}

function normalizedEdges(document, nodesById) {
  const seenIds = new Set();
  return (Array.isArray(document?.edges) ? document.edges : []).flatMap((edge, index) => {
    const id = text(edge?.id, `edge-${index + 1}`);
    const source = text(edge?.source);
    const target = text(edge?.target);
    if (!source || !target || source === target || seenIds.has(id) || !nodesById.has(source) || !nodesById.has(target)) return [];
    seenIds.add(id);
    return [{ id, source, target, label: text(edge.label), index }];
  });
}

function boundsFor(nodes, padding, minWidth, minHeight) {
  if (!nodes.length) return { x: 0, y: 0, width: minWidth, height: minHeight };

  const minX = Math.min(...nodes.map((node) => node.x));
  const minY = Math.min(...nodes.map((node) => node.y));
  const maxX = Math.max(...nodes.map((node) => node.x + node.width));
  const maxY = Math.max(...nodes.map((node) => node.y + node.height));
  const contentWidth = maxX - minX + (padding * 2);
  const contentHeight = maxY - minY + (padding * 2);
  return {
    x: minX - padding - Math.max(0, minWidth - contentWidth) / 2,
    y: minY - padding - Math.max(0, minHeight - contentHeight) / 2,
    width: Math.max(minWidth, contentWidth),
    height: Math.max(minHeight, contentHeight)
  };
}

function pngSize({ width, height }) {
  const scale = Math.min(2, MAX_PNG_DIMENSION / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function edgeEndpoints(source, target) {
  const sourceCenter = { x: source.x + source.width / 2, y: source.y + source.height / 2 };
  const targetCenter = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
  const delta = { x: targetCenter.x - sourceCenter.x, y: targetCenter.y - sourceCenter.y };
  const sourceScale = Math.min(
    (source.width / 2) / Math.max(1, Math.abs(delta.x)),
    (source.height / 2) / Math.max(1, Math.abs(delta.y))
  );
  const targetScale = Math.min(
    (target.width / 2) / Math.max(1, Math.abs(delta.x)),
    (target.height / 2) / Math.max(1, Math.abs(delta.y))
  );
  return {
    x1: sourceCenter.x + delta.x * sourceScale,
    y1: sourceCenter.y + delta.y * sourceScale,
    x2: targetCenter.x - delta.x * targetScale,
    y2: targetCenter.y - delta.y * targetScale
  };
}

function labelWidth(context, font, fallbackWidth) {
  if (!context) return (label) => Array.from(label).length * fallbackWidth;
  return (label) => {
    context.font = font;
    return context.measureText(label).width;
  };
}

function fittingPrefix(label, availableWidth, measure, suffix = '') {
  const segments = Array.from(labelSegments.segment(label), ({ index }) => index);
  segments.push(label.length);
  let first = 0;
  let last = segments.length - 1;
  while (first < last) {
    const middle = Math.ceil((first + last) / 2);
    const candidate = label.slice(0, segments[middle]).trimEnd() + suffix;
    if (measure(candidate) <= availableWidth) first = middle;
    else last = middle - 1;
  }
  return label.slice(0, segments[first]).trimEnd();
}

function truncateLabel(label, availableWidth, measure) {
  if (measure(label) <= availableWidth) return label;
  if (measure('…') > availableWidth) return '';
  return `${fittingPrefix(label, availableWidth, measure, '…')}…`;
}

function wrapNodeLabel(value, availableWidth, measure) {
  const label = displayLabel(value);
  if (measure(label) <= availableWidth) return [label];
  const prefix = fittingPrefix(label, availableWidth, measure);
  if (!prefix) return [truncateLabel(label, availableWidth, measure)];
  const wordBreak = label[prefix.length] === ' ' ? prefix.length : prefix.lastIndexOf(' ');
  const firstLine = wordBreak > 0 ? prefix.slice(0, wordBreak) : prefix;
  return [firstLine, truncateLabel(label.slice(firstLine.length).trimStart(), availableWidth, measure)];
}

function svgText(value) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu, '\ufffd');
}

function displayLabel(value) {
  return svgText(value).replace(/[\t\n\r ]+/g, ' ');
}

/** Escape untrusted text before placing it in an SVG XML text or title node. */
export function escapeSvgText(value) {
  return svgText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function renderPlanningDiagram(document, serviceCatalog, options, rasterCanvas) {
  const services = serviceLookup(serviceCatalog);
  const nodes = normalizedNodes(document, services);
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const edges = normalizedEdges(document, nodesById);
  const padding = Math.max(0, finiteNumber(options.padding, DEFAULT_PADDING));
  const minWidth = Math.max(1, finiteNumber(options.minWidth, DEFAULT_MIN_WIDTH));
  const minHeight = Math.max(1, finiteNumber(options.minHeight, DEFAULT_MIN_HEIGHT));
  const bounds = boundsFor(nodes, padding, minWidth, minHeight);
  const { width, height } = rasterCanvas ? pngSize(bounds) : bounds;
  const title = text(options.title, text(document?.name, 'AWS architecture'));
  const background = safeColor(options.background, DEFAULT_BACKGROUND);
  const context = (rasterCanvas ?? globalThis.document?.createElement('canvas'))?.getContext('2d');
  const measureNode = labelWidth(context, NODE_FONT, 8);
  const measureService = labelWidth(context, SERVICE_FONT, 6);
  const measureEdge = labelWidth(context, EDGE_FONT, 7);

  const edgeMarkup = edges.map((edge) => {
    const { x1, y1, x2, y2 } = edgeEndpoints(nodesById.get(edge.source), nodesById.get(edge.target));
    const labelX = (x1 + x2) / 2;
    const labelY = (y1 + y2) / 2 - 8;
    const viewWidth = 2 * Math.min(labelX - bounds.x, bounds.x + bounds.width - labelX) - 12;
    const gapWidth = Math.abs(y2 - y1) < 32 ? Math.max(0, Math.abs(x2 - x1) - 8) : viewWidth;
    const caption = truncateLabel(displayLabel(edge.label), Math.min(200, viewWidth, gapWidth), measureEdge);
    const label = caption
      ? `<text class="edge-label" x="${number(labelX)}" y="${number(labelY)}" text-anchor="middle">${escapeSvgText(caption)}</text>`
      : '';
    return `<g class="edge"><title>${escapeSvgText(edge.label || `${edge.source} to ${edge.target}`)}</title><line x1="${number(x1)}" y1="${number(y1)}" x2="${number(x2)}" y2="${number(y2)}" marker-end="url(#planning-export-arrow)"/>${label}</g>`;
  }).join('');

  const nodeMarkup = nodes.map((node) => {
    const labelSpace = Math.max(0, node.width - 30);
    const nameLines = wrapNodeLabel(node.name, labelSpace, measureNode);
    const serviceName = truncateLabel(displayLabel(node.serviceName), labelSpace, measureService);
    const firstLineY = node.y + Math.max(42, node.height / 2 + 6 - (nameLines.length - 1) * 8);
    const labels = nameLines.map((line, index) => `<tspan x="${number(node.x + 18)}" y="${number(firstLineY + index * 16)}">${escapeSvgText(line)}</tspan>`).join('');
    return `<g class="node"><title>${escapeSvgText(`${node.name} (${node.serviceName})`)}</title><rect class="node-card" x="${number(node.x)}" y="${number(node.y)}" width="${number(node.width)}" height="${number(node.height)}" rx="12" fill="#ffffff"/><rect class="node-accent" x="${number(node.x)}" y="${number(node.y)}" width="8" height="${number(node.height)}" rx="4" fill="${node.color}"/><text class="service-label" x="${number(node.x + 18)}" y="${number(node.y + 22)}">${escapeSvgText(serviceName)}</text><text class="node-label">${labels}</text></g>`;
  }).join('');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${number(bounds.x)} ${number(bounds.y)} ${number(bounds.width)} ${number(bounds.height)}" width="${number(width)}" height="${number(height)}" role="img" aria-labelledby="planning-export-title planning-export-description"><title id="planning-export-title">${escapeSvgText(title)}</title><desc id="planning-export-description">Architecture diagram with ${nodes.length} services and ${edges.length} directed connections.</desc><defs><marker id="planning-export-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b"/></marker><style>.edge line{stroke:#64748b;stroke-width:2;fill:none}.edge-label{font:${EDGE_FONT};fill:#475569;paint-order:stroke;stroke:${background};stroke-width:5;stroke-linejoin:round}.node-card{stroke:#cbd5e1;stroke-width:1.25}.service-label{font:${SERVICE_FONT};fill:#64748b}.node-label{font:${NODE_FONT};fill:#172033}</style></defs><rect x="${number(bounds.x)}" y="${number(bounds.y)}" width="${number(bounds.width)}" height="${number(bounds.height)}" fill="${background}"/>${edgeMarkup}${nodeMarkup}</svg>`;
  return { svg, width, height };
}

/** Creates a standalone SVG using the service names and colors from the planning palette. */
export function renderPlanningArchitectureSvg(document, serviceCatalog, options = {}) {
  return renderPlanningDiagram(document, serviceCatalog, options).svg;
}

function imageFilename(name, extension) {
  const stem = text(name, 'architecture')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100)
    .toLowerCase() || 'architecture';
  return `${stem}.${extension}`;
}

export function svgFilename(name) {
  return imageFilename(name, 'svg');
}

/** Return the data a React/UI event handler needs to download the rendered SVG. */
export function createPlanningSvgArtifact(document, serviceCatalog, options = {}) {
  return {
    filename: svgFilename(options.filename || document?.name),
    mimeType: SVG_MIME_TYPE,
    svg: renderPlanningArchitectureSvg(document, serviceCatalog, options)
  };
}

function downloadBlob(blob, filename, browser) {
  const link = browser.document.createElement('a');
  const url = browser.URL.createObjectURL(blob);
  try {
    link.href = url;
    link.download = filename;
    link.click();
  } finally {
    const revoke = () => browser.URL.revokeObjectURL(url);
    if (browser.setTimeout) browser.setTimeout(revoke, 0);
    else globalThis.setTimeout(revoke, 0);
  }
  return url;
}

/** Trigger a browser download. The browser object is injectable for tests. */
export function downloadPlanningSvgArtifact(artifact, browser = globalThis) {
  if (!artifact?.svg || !artifact?.filename) throw new TypeError('A planning SVG artifact with filename and SVG content is required.');
  if (!browser?.document?.createElement || !browser?.URL?.createObjectURL || !browser?.URL?.revokeObjectURL || !browser?.Blob) {
    throw new Error('SVG downloads require browser Blob, URL, and document APIs.');
  }
  return downloadBlob(new browser.Blob([artifact.svg], { type: artifact.mimeType || SVG_MIME_TYPE }), artifact.filename, browser);
}

/** Render the full diagram as a PNG in the browser, independent of the planner viewport. */
export async function downloadPlanningPng(document, serviceCatalog, browser = globalThis) {
  const canvas = browser.document.createElement('canvas');
  const { svg, width, height } = renderPlanningDiagram(document, serviceCatalog, {}, canvas);
  const image = new browser.Image();
  const svgUrl = browser.URL.createObjectURL(new browser.Blob([svg], { type: SVG_MIME_TYPE }));
  try {
    image.src = svgUrl;
    await image.decode();
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The image canvas is unavailable.');
    context.drawImage(image, 0, 0);
    const png = await new Promise((resolve) => canvas.toBlob(resolve, PNG_MIME_TYPE));
    if (!png) throw new Error('The diagram could not be encoded as PNG.');
    downloadBlob(png, imageFilename(document?.name, 'png'), browser);
  } finally {
    browser.URL.revokeObjectURL(svgUrl);
    canvas.width = canvas.height = 0;
  }
}
