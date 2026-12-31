import { DEFAULT_NODE_HEIGHT, DEFAULT_NODE_WIDTH, overlapsAny, PLANNING_CANVAS_SIZE, PLANNING_NODE_GAP } from './liveTopology.mjs';
import { DEFAULT_PLANNING_ZOOM, MIN_PLANNING_ZOOM } from '../planningDocument.mjs';

export function findPlanningNodes(nodes, catalog, query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return nodes.filter((node) => {
    const fields = [node.name, node.serviceKey, catalog.get(node.serviceKey)?.name, node.resourceId, node.region, node.targetAvailabilityZone, node.note, node.terraformAddress];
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

export function findServicePlacement(nodes, viewport, zoom, pan, source, overview) {
  const width = source?.width || DEFAULT_NODE_WIDTH;
  const height = source?.height || DEFAULT_NODE_HEIGHT;
  const gap = PLANNING_NODE_GAP;
  const maxX = PLANNING_CANVAS_SIZE - width;
  const maxY = PLANNING_CANVAS_SIZE - height;
  const inset = 18;
  const start = {
    x: Math.min(maxX, Math.max(0, inset - pan.x / zoom)),
    y: Math.min(maxY, Math.max(0, inset - pan.y / zoom))
  };
  const candidates = source ? [
    { x: source.x + width + gap, y: source.y },
    { x: source.x, y: source.y + height + gap },
    { x: source.x - width - gap, y: source.y },
    { x: source.x, y: source.y - height - gap }
  ] : [];
  candidates.push(start);
  for (let y = inset; y <= maxY; y += height + gap) {
    for (let x = inset; x <= maxX; x += width + gap) candidates.push({ x, y });
  }

  function revealAxis(position, size, dimension, current) {
    const near = (inset - position) * zoom;
    const far = dimension - (position + size + inset) * zoom;
    const desired = Math.max(near, Math.min(current, far));
    return Math.min(0, Math.max(dimension - PLANNING_CANVAS_SIZE * zoom, desired));
  }

  let best = { ...start, pan };
  let leastMovement = Infinity;
  for (const point of candidates) {
    if (point.x < 0 || point.y < 0 || point.x > maxX || point.y > maxY) continue;
    if (overlapsAny({ ...point, width, height }, nodes)) continue;
    const x = revealAxis(point.x, width, viewport.width, pan.x);
    const y = revealAxis(point.y, height, viewport.height, pan.y);
    if (overview) {
      const left = viewport.left + point.x * zoom + x;
      const top = viewport.top + point.y * zoom + y;
      if (left < overview.right && left + width * zoom > overview.left
        && top < overview.bottom && top + height * zoom > overview.top) continue;
    }
    const movement = Math.abs(x - pan.x) + Math.abs(y - pan.y);
    if (movement < leastMovement) {
      best = { ...point, pan: { x, y } };
      leastMovement = movement;
      if (movement === 0) break;
    }
  }
  return best;
}
