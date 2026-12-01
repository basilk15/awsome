import { DEFAULT_NODE_HEIGHT, DEFAULT_NODE_WIDTH, PLANNING_CANVAS_SIZE } from './liveTopology.mjs';
import { DEFAULT_PLANNING_ZOOM, MIN_PLANNING_ZOOM } from '../planningDocument.mjs';

export function findPlanningNodes(nodes, catalog, query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return nodes.filter((node) => {
    const fields = [node.name, node.serviceKey, catalog.get(node.serviceKey)?.name, node.resourceId, node.region];
    const searchable = fields.join(' ').toLowerCase();
    return words.every((word) => searchable.includes(word));
  }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id));
}

export function panToPlanningNode(node, zoom, viewport) {
  const centerAxis = (position, size, dimension) => {
    const desired = dimension / 2 - (position + size / 2) * zoom;
    const minimum = Math.min(0, dimension - PLANNING_CANVAS_SIZE * zoom);
    return Math.min(0, Math.max(minimum, desired));
  };
  return {
    x: centerAxis(node.x, node.width || DEFAULT_NODE_WIDTH, viewport.width),
    y: centerAxis(node.y, node.height || DEFAULT_NODE_HEIGHT, viewport.height)
  };
}

export function panToRevealPlanningNode(node, zoom, pan, viewport) {
  const revealAxis = (position, size, offset, length) => {
    const padding = Math.max(0, Math.min(12, (length - size * zoom) / 2));
    const near = position * zoom + offset;
    const far = near + size * zoom;
    const adjustment = near < padding ? padding - near : Math.min(0, length - padding - far);
    return Math.min(0, Math.max(length - PLANNING_CANVAS_SIZE * zoom, offset + adjustment));
  };
  return {
    x: revealAxis(node.x, node.width || DEFAULT_NODE_WIDTH, pan.x, viewport.width),
    y: revealAxis(node.y, node.height || DEFAULT_NODE_HEIGHT, pan.y, viewport.height)
  };
}

export function fitPlanningNodes(nodes, viewport) {
  if (!nodes.length || viewport.width <= 0 || viewport.height <= 0) return null;
  let left = Infinity;
  let top = Infinity;
  let right = 0;
  let bottom = 0;
  for (const node of nodes) {
    left = Math.min(left, node.x);
    top = Math.min(top, node.y);
    right = Math.max(right, node.x + (node.width || DEFAULT_NODE_WIDTH));
    bottom = Math.max(bottom, node.y + (node.height || DEFAULT_NODE_HEIGHT));
  }
  const width = right - left;
  const height = bottom - top;
  const padding = Math.min(24, viewport.width / 8, viewport.height / 8);
  const zoom = Math.max(MIN_PLANNING_ZOOM, Math.min(
    DEFAULT_PLANNING_ZOOM,
    (viewport.width - 2 * padding) / width,
    (viewport.height - 2 * padding) / height
  ));
  const pan = panToPlanningNode({ x: left, y: top, width, height }, zoom, viewport);
  return { zoom, pan };
}
