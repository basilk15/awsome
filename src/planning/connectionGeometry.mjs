// One lane per connection between the same pair of cards, regardless of
// direction. Use stable IDs instead of a separator that might occur in an ARN.
export function connectionOffsets(edges) {
  const pairs = new Map();
  for (const { id, source, target } of edges) {
    const key = JSON.stringify(source < target ? [source, target] : [target, source]);
    if (!pairs.has(key)) pairs.set(key, []);
    pairs.get(key).push(id);
  }
  const offsets = new Map();
  for (const ids of pairs.values()) {
    if (ids.length < 2) continue;
    const gap = Math.min(30, 44 / (ids.length - 1));
    ids.forEach((id, i) => offsets.set(id, (i - (ids.length - 1) / 2) * gap));
  }
  return offsets;
}

// Intersect parallel rays with both card rectangles. A shift stays within
// the shortest side, even after resizing. Share endpoints with SVG and PNG.
export function edgeEndpoints(source, target, offset = 0) {
  const a = { x: source.x + source.width / 2, y: source.y + source.height / 2 };
  const b = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const shift = Math.sign(offset) * Math.min(Math.abs(offset), Math.min(
    source.width, target.width, source.height, target.height
  ) * .36);
  const sx = horizontal ? 0 : shift;
  const sy = horizontal ? shift : 0;
  const scale = (node, direction) => {
    if (!dx && !dy) return 0;
    return Math.min(
      dx ? (node.width / 2 - direction * Math.sign(dx) * sx) / Math.abs(dx) : Infinity,
      dy ? (node.height / 2 - direction * Math.sign(dy) * sy) / Math.abs(dy) : Infinity
    );
  };
  const start = scale(source, 1);
  const end = scale(target, -1);
  const x1 = a.x + sx + dx * start;
  const y1 = a.y + sy + dy * start;
  const x2 = b.x + sx - dx * end;
  const y2 = b.y + sy - dy * end;
  return {
    x1, y1, x2, y2,
    labelX: (x1 + x2) / 2,
    labelY: (y1 + y2) / 2 + (shift > 0 ? 16 : -8)
  };
}
