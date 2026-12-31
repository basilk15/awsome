import { downloadBlob } from '../download.mjs';
import { pngDimensions } from '../topologyPng.mjs';

const DEFAULT_NODE_WIDTH = 168;
const DEFAULT_NODE_HEIGHT = 84;
const DEFAULT_NODE_COLOR = '#5b6b82';
const DEFAULT_BACKGROUND = '#f8fafc';
const DEFAULT_PADDING = 56;
const DEFAULT_MIN_WIDTH = 640;
const DEFAULT_MIN_HEIGHT = 400;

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
      serviceKey,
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
    y2: targetCenter.y - delta.y * targetScale,
    labelX: (sourceCenter.x + targetCenter.x) / 2,
    labelY: (sourceCenter.y + targetCenter.y) / 2 - 8
  };
}


function truncate(value, width, measure) {
  if (measure(value) <= width) return value;
  let result = '';
  for (const char of value) {
    if (measure(result + char + '…') > width) break;
    result += char;
  }
  return result.trimEnd() + '…';
}

function wrapLabel(value, width, measure) {
  const characters = Array.from(value.replace(/\s+/g, ' '));
  if (measure(value) <= width) return [value];
  let line = '';
  for (const char of characters) {
    if (measure(line + char) > width) break;
    line += char;
  }
  if (line.includes(' ') && characters[Array.from(line).length] !== ' ') {
    line = line.slice(0, line.lastIndexOf(' '));
  }
  return [line.trim(), truncate(characters.slice(Array.from(line).length).join('').trim(), width, measure)];
}

function textWidth(weight, size) {
  const ctx = globalThis.document?.createElement('canvas').getContext('2d');
  if (ctx) ctx.font = `${weight} ${size}px system-ui,sans-serif`;
  return value => ctx ? ctx.measureText(value).width : Array.from(value).length * size * .58;
}

/** Escape untrusted text before placing it in an SVG XML text or title node. */
export function escapeSvgText(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu, '\ufffd')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Creates a standalone SVG representation of a normalized planning document.
 * The service catalog is intentionally supplied by the UI so the export always
 * uses the same service names and colors as the planning palette.
 */
export function renderPlanningArchitectureSvg(document, serviceCatalog, options = {}) {
  const services = serviceLookup(serviceCatalog);
  const nodes = normalizedNodes(document, services);
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const edges = normalizedEdges(document, nodesById);
  const padding = Math.max(0, finiteNumber(options.padding, DEFAULT_PADDING));
  const minWidth = Math.max(1, finiteNumber(options.minWidth, DEFAULT_MIN_WIDTH));
  const minHeight = Math.max(1, finiteNumber(options.minHeight, DEFAULT_MIN_HEIGHT));
  const bounds = boundsFor(nodes, padding, minWidth, minHeight);
  const title = text(options.title, text(document?.name, 'AWS architecture'));
  const background = safeColor(options.background, DEFAULT_BACKGROUND);

  const nameWidth = textWidth(600, 14);
  const serviceWidth = textWidth(600, 11);
  const labelWidth = textWidth(500, 12);
  const edgeMarkup = edges.map((edge) => {
    const geometry = edgeEndpoints(nodesById.get(edge.source), nodesById.get(edge.target));
    const available = Math.abs(geometry.x2 - geometry.x1);
    const width = Math.abs(geometry.y2 - geometry.y1) > 50 ? 160 : Math.max(32, available - 6);
    const label = edge.label && options.showLabels !== false
      ? `<text class="edge-label" x="${number(geometry.labelX)}" y="${number(geometry.labelY)}" text-anchor="middle">${escapeSvgText(truncate(edge.label, width, labelWidth))}</text>`
      : '';
    return `<g class="edge"><title>${escapeSvgText(edge.label || `${edge.source} to ${edge.target}`)}</title><line x1="${number(geometry.x1)}" y1="${number(geometry.y1)}" x2="${number(geometry.x2)}" y2="${number(geometry.y2)}" marker-end="url(#planning-export-arrow)"/>${label}</g>`;
  }).join('');

  // Reuse embedded icons even when a service occurs thousands of times.
  const iconIds = new Map();
  const iconMarkup = [];
  const nodeMarkup = nodes.map((node) => {
    const icon = options.icons?.get(node.serviceKey);
    const hasIcon = /^data:image\/svg\+xml(?:;base64)?,/.test(icon);
    if (hasIcon && !iconIds.has(icon)) {
      const id = `service-${iconIds.size}`;
      iconIds.set(icon, id);
      iconMarkup.push(`<image id="${id}" width="36" height="36" href="${escapeSvgText(icon)}"/>`);
    }
    const centerY = node.y + node.height / 2;
    const inset = hasIcon ? 58 : 18;
    const width = Math.max(20, node.width - inset - 9);
    const service = serviceWidth(node.serviceName) <= width ? node.serviceName
      : node.serviceName.replace(/^(?:Amazon|AWS) /, '')
        .replace('Application Load Balancer', 'ALB').replace('Network Load Balancer', 'NLB')
        .replace('Load Balancer Target Group', 'Target group').replace('Load Balancer Listener', 'Listener')
        .replace('Transit Gateway', 'TGW');
    const nameLines = wrapLabel(node.name, width, nameWidth);
    const firstLineY = centerY + (nameLines.length === 1 ? 12 : 4);
    const x = number(node.x + inset);
    const name = nameLines.map((line, index) =>
      `<tspan x="${x}" y="${number(firstLineY + index * 17)}">${escapeSvgText(line)}</tspan>`).join('');
    const accent = hasIcon
      ? `<use href="#${iconIds.get(icon)}" x="${number(node.x + 12)}" y="${number(centerY - 18)}"/>`
      : `<rect class="node-accent" x="${number(node.x)}" y="${number(node.y)}" width="8" height="${number(node.height)}" rx="4" fill="${node.color}"/>`;
    return `<g class="node"><title>${escapeSvgText(`${node.name} (${node.serviceName})`)}</title>` +
      `<rect class="node-card" x="${number(node.x)}" y="${number(node.y)}" width="${number(node.width)}" height="${number(node.height)}" rx="12" fill="#ffffff"/>` +
      accent + `<text class="service-label" x="${x}" y="${number(firstLineY - 19)}">${escapeSvgText(truncate(service, width, serviceWidth))}</text>` +
      `<text class="node-label">${name}</text></g>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${number(bounds.x)} ${number(bounds.y)} ${number(bounds.width)} ${number(bounds.height)}" width="${number(bounds.width)}" height="${number(bounds.height)}" role="img" aria-labelledby="planning-export-title planning-export-description"><title id="planning-export-title">${escapeSvgText(title)}</title><desc id="planning-export-description">Architecture diagram with ${nodes.length} services and ${edges.length} directed connections.</desc><defs>${iconMarkup.join('')}<marker id="planning-export-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b"/></marker><style>.edge line{stroke:#64748b;stroke-width:2;fill:none}.edge-label{font:500 12px system-ui,sans-serif;fill:#475569;paint-order:stroke;stroke:${background};stroke-width:5;stroke-linejoin:round}.node-card{stroke:#cbd5e1;stroke-width:1.25}.service-label{font:600 11px system-ui,sans-serif;fill:#64748b}.node-label{font:600 14px system-ui,sans-serif;fill:#172033}</style></defs><rect x="${number(bounds.x)}" y="${number(bounds.y)}" width="${number(bounds.width)}" height="${number(bounds.height)}" fill="${background}"/>${edgeMarkup}${nodeMarkup}</svg>`;
}

export function svgFilename(name) {
  const stem = text(name, 'architecture')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100)
    .toLowerCase() || 'architecture';
  return `${stem}.svg`;
}

/** Return the data a React/UI event handler needs to download the rendered SVG. */
export function createPlanningSvgArtifact(document, serviceCatalog, options = {}) {
  return {
    filename: svgFilename(options.filename || document?.name),
    mimeType: 'image/svg+xml;charset=utf-8',
    svg: renderPlanningArchitectureSvg(document, serviceCatalog, options)
  };
}

/** Trigger a browser download. The browser object is injectable for tests. */
export function downloadPlanningSvgArtifact(artifact, browser = globalThis) {
  if (!artifact?.svg || !artifact?.filename) throw new TypeError('A planning SVG artifact with filename and SVG content is required.');
  if (!browser?.document?.createElement || !browser?.URL?.createObjectURL || !browser?.URL?.revokeObjectURL || !browser?.Blob) {
    throw new Error('SVG downloads require browser Blob, URL, and document APIs.');
  }
  return downloadBlob(new browser.Blob([artifact.svg], { type: artifact.mimeType || 'image/svg+xml;charset=utf-8' }), artifact.filename, browser);
}

// The SVG is self-contained, so the bitmap works offline and has the same
// geometry as the vector export. The output is capped at 4096 px per side.
export async function planningPng(artifact) {
  const url = URL.createObjectURL(new Blob([artifact.svg], { type: artifact.mimeType }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { maxWidth, maxHeight } = pngDimensions({ w: image.naturalWidth, h: image.naturalHeight });
    const canvas = document.createElement('canvas');
    canvas.width = maxWidth;
    canvas.height = maxHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This device cannot render a bitmap.');
    ctx.drawImage(image, 0, 0, maxWidth, maxHeight);
    return await new Promise((resolve, reject) => canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode the architecture image.'));
    }, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}
