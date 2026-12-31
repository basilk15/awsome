// Record only positions that actually changed. Bound both the number of
// edits and the number of moved cards retained for large inventories.
const MAX_EDITS = 30;
const MAX_MOVES = 30000;

export function createLayoutHistory(layout = 'reset') {
  return { layout, past: [], future: [] };
}

export function rememberLayout(history, before, after, layout) {
  const moves = [];
  for (const [id, previous] of before) {
    const next = after.get(id);
    if (next && (previous.x !== next.x || previous.y !== next.y)) {
      moves.push({ id, from: { ...previous }, to: { ...next } });
    }
  }
  const nextLayout = layout ?? history.layout;
  if (!moves.length && history.layout === nextLayout) return history;
  const entry = { moves, from: history.layout, to: nextLayout, fit: layout != null };
  const past = [...history.past, entry].slice(-MAX_EDITS);
  let count = past.reduce((sum, item) => sum + item.moves.length, 0);
  while (past.length > 1 && count > MAX_MOVES) count -= past.shift().moves.length;
  return { past, future: [], layout: nextLayout };
}

export function stepLayout(history, redo = false) {
  const stack = redo ? history.future : history.past;
  const entry = stack.at(-1);
  if (!entry) return null;
  const side = redo ? 'to' : 'from';
  return {
    positions: new Map(entry.moves.map(move => [move.id, { ...move[side] }])),
    fit: entry.fit,
    history: {
      layout: entry[side],
      past: redo ? [...history.past, entry] : history.past.slice(0, -1),
      future: redo ? history.future.slice(0, -1) : [...history.future, entry]
    }
  };
}
