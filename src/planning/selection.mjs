import { MAX_PLANNING_EDGES, MAX_PLANNING_NODES, MAX_PLANNING_NODE_NAME_LENGTH } from '../planningDocument.mjs';
import { PLANNING_CANVAS_SIZE as size, PLANNING_NODE_GAP as gap } from './liveTopology.mjs';

export function boundsOf(nodes) {
  const left = Math.min(...nodes.map(node => node.x));
  const top = Math.min(...nodes.map(node => node.y));
  const right = Math.max(...nodes.map(node => node.x + node.width));
  const bottom = Math.max(...nodes.map(node => node.y + node.height));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

// Clamp one translation for the whole selection so edge nodes never flatten
// the group. Snap the grabbed card, not each service independently.
export function translation(bounds, dx, dy, snapAnchor) {
  if (snapAnchor) {
    dx = Math.round((snapAnchor.x + dx) / 20) * 20 - snapAnchor.x;
    dy = Math.round((snapAnchor.y + dy) / 20) * 20 - snapAnchor.y;
  }
  return {
    dx: Math.max(-bounds.left, Math.min(size - bounds.right, dx)),
    dy: Math.max(-bounds.top, Math.min(size - bounds.bottom, dy))
  };
}

export function translateSelection(nodes, ids, { dx, dy }) {
  return nodes.map(node => ids.has(node.id) ? { ...node, x: node.x + dx, y: node.y + dy } : node);
}

export function rowOrColumn(nodes, ids, row) {
  const selected = nodes.filter(node => ids.has(node.id));
  const axis = row ? 'x' : 'y';
  const dimension = row ? 'width' : 'height';
  const bounds = boundsOf(selected);
  const length = selected.reduce((total, node) => total + node[dimension], (selected.length - 1) * gap);
  if (length > size) return null;
  let start = Math.min(row ? bounds.left : bounds.top, size - length);
  const placed = new Map();
  for (const node of selected.sort((a, b) => a[axis] - b[axis])) {
    placed.set(node.id, { ...node, x: row ? start : bounds.left, y: row ? bounds.top : start });
    start += node[dimension] + gap;
  }
  return nodes.map(node => placed.get(node.id) || node);
}

function freeSpot(nodes, bounds) {
  const { left, top, right, bottom, width, height } = bounds;
  const candidates = [
    [left, top], [right + gap, top], [left, bottom + gap], [left - width - gap, top], [left, top - height - gap]
  ];
  for (let y = gap; y + height <= size; y += height + gap) {
    for (let x = gap; x + width <= size; x += width + gap) candidates.push([x, y]);
  }
  return candidates.find(([x, y]) => x >= 0 && y >= 0 && x + width <= size && y + height <= size &&
    nodes.every(n => n.x + n.width + gap <= x || x + width + gap <= n.x ||
      n.y + n.height + gap <= y || y + height + gap <= n.y));
}

// The planner clipboard lives only in memory. Keep local indexes for the
// internal links, never AWS identities, source fields or document IDs.
export function selectionSnapshot(nodes, edges, ids) {
  const group = nodes.filter(node => ids.has(node.id));
  const index = new Map(group.map((node, i) => [node.id, i]));
  return {
    nodes: group.map(({ name, serviceKey, x, y, width, height, note }) => ({
      name, serviceKey, x, y, width, height, ...(note ? { note } : {})
    })),
    edges: edges.filter(({ source, target }) => index.has(source) && index.has(target))
      .map(({ source, target, label }) => ({
        source: index.get(source), target: index.get(target), ...(label ? { label } : {})
      }))
  };
}

export function pasteSelection(nodes, edges, group, makeId, duplicate = false) {
  if (!group?.nodes.length) return null;
  if (nodes.length + group.nodes.length > MAX_PLANNING_NODES || edges.length + group.edges.length > MAX_PLANNING_EDGES) {
    return { error: 'The copy would exceed the architecture size limit.' };
  }
  const bounds = boundsOf(group.nodes);
  const point = freeSpot(nodes, bounds);
  if (!point) return { error: 'No room for this group. Try a smaller selection or compact the diagram.' };
  const suffix = ' (copy)';
  const copies = group.nodes.map(node => ({
    ...node, id: makeId(), x: node.x + point[0] - bounds.left, y: node.y + point[1] - bounds.top,
    name: duplicate ? node.name.slice(0, MAX_PLANNING_NODE_NAME_LENGTH - suffix.length).trimEnd() + suffix : node.name
  }));
  const links = group.edges.map(({ source, target, label }) => ({
    id: makeId(), source: copies[source].id, target: copies[target].id, ...(label ? { label } : {})
  }));
  return { copies, links };
}

export function copySelection(nodes, edges, ids, makeId) {
  return pasteSelection(nodes, edges, selectionSnapshot(nodes, edges, ids), makeId, true);
}

export function centerNodes(nodes) {
  if (!nodes.length) return [];
  const bounds = boundsOf(nodes);
  const dx = (size - bounds.width) / 2 - bounds.left;
  const dy = (size - bounds.height) / 2 - bounds.top;
  return nodes.map(node => ({ ...node, x: node.x + dx, y: node.y + dy }));
}

// A drag box is measured in viewport pixels. Convert its two corners with
// the same transform used by the canvas, including non-integer zoom levels.
export function boxSelection(nodes, rect, zoom, pan) {
  const left = (rect.left - pan.x) / zoom;
  const top = (rect.top - pan.y) / zoom;
  const right = left + rect.width / zoom;
  const bottom = top + rect.height / zoom;
  return new Set(nodes.filter(node => node.x < right && node.x + node.width > left &&
    node.y < bottom && node.y + node.height > top).map(node => node.id));
}
