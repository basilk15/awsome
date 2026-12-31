// All input and output coordinates are top-left. The topology renderer converts
// to center coordinates at its boundary. Preserve node IDs and document order.
function layersFor(nodes, edges) {
  const links = new Map(nodes.map(node => [node.id, { parents: [], children: [], remaining: 0, depth: 0 }]));
  for (const { source, target } of edges) {
    if (!links.has(source) || !links.has(target) || source === target) continue;
    links.get(source).children.push(target);
    links.get(target).parents.push(source);
    links.get(target).remaining++;
  }

  const queue = nodes.filter(node => !links.get(node.id).remaining).map(node => node.id);
  const visited = new Set();
  let fallback = 0;
  for (let i = 0; i < nodes.length; i++) {
    // Start a new chain when a cycle prevents any more nodes becoming ready.
    if (i === queue.length) {
      while (visited.has(nodes[fallback].id)) fallback++;
      queue.push(nodes[fallback].id);
    }
    const id = queue[i];
    visited.add(id);
    const current = links.get(id);
    for (const child of current.children) {
      if (visited.has(child)) continue;
      const next = links.get(child);
      next.depth = Math.max(next.depth, current.depth + 1);
      if (!--next.remaining) queue.push(child);
    }
  }

  const layers = [];
  for (const node of nodes) (layers[links.get(node.id).depth] ??= []).push(node);
  // Place siblings together. The normalized parent position also works for
  // links spanning several rows with very different widths.
  const centers = new Map();
  for (const layer of layers) {
    const order = new Map();
    for (const node of layer) {
      const parents = links.get(node.id).parents.filter(id => centers.has(id));
      order.set(node.id, parents.length ? parents.reduce((n, id) => n + centers.get(id), 0) / parents.length : 0.5);
    }
    layer.sort((a, b) => order.get(a.id) - order.get(b.id));
    layer.forEach((node, i) => centers.set(node.id, (i + 0.5) / layer.length));
  }
  return layers;
}

function gridRows(nodes, columns) {
  const rows = [];
  for (let i = 0; i < nodes.length; i += columns) rows.push(nodes.slice(i, i + columns));
  return rows;
}

function positionLayers(layers, horizontal, gap, limit) {
  const across = horizontal ? 'height' : 'width';
  const along = horizontal ? 'width' : 'height';
  const indent = Number.isFinite(limit) ? 24 : 0;
  const span = layer => layer.reduce((total, node) => total + node[across], (layer.length - 1) * gap);
  const widest = layers.reduce((max, layer) => Math.max(max, span(layer)), 0);
  if (widest + indent * 2 > limit) return null;
  const positions = new Map();
  let y = indent;
  for (const layer of layers) {
    const depth = layer.reduce((max, node) => Math.max(max, node[along]), 0);
    if (y + depth + indent > limit) return null;
    let x = indent + (widest - span(layer)) / 2;
    for (const node of layer) {
      const mid = y + (depth - node[along]) / 2;
      positions.set(node.id, horizontal ? { x: mid, y: x } : { x, y: mid });
      x += node[across] + gap;
    }
    y += depth + gap * 1.55;
  }
  return positions;
}

export function arrangeGraph(nodes, edges, layout, limit = Infinity) {
  if (!nodes.length) return [];
  const grid = layout === 'grid';
  const horizontal = layout === 'horizontal';
  const layers = grid ? null : layersFor(nodes, edges);
  const columns = Math.max(1, Math.round(Math.sqrt(nodes.length * 0.8)));
  for (const space of [56, 32, 16, 6]) {
    const rows = grid ? gridRows(nodes, columns) : layers;
    const positions = positionLayers(rows, horizontal, space, limit);
    if (positions) return nodes.map(node => ({ ...node, ...positions.get(node.id) }));
  }
  // A long chain or a wide fan-out may not fit on the finite planning canvas.
  // Leave the original untouched if even a compact grid would overlap.
  const width = nodes.reduce((max, node) => Math.max(max, node.width), 0);
  const fittingColumns = Math.floor((limit - 42) / (width + 6));
  if (fittingColumns < 1) return null;
  const positions = positionLayers(gridRows(nodes, fittingColumns), false, 6, limit);
  return positions && nodes.map(node => ({ ...node, ...positions.get(node.id) }));
}
