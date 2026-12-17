const MAX_ID_PREFIX_LENGTH = 12;

function compactIdLabel(id, collisions) {
  // FNV-1a over the full ID also distinguishes IDs that differ only in the middle.
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index++) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193);
  }
  // The escaped literal ID prefixes cannot contain '#'.
  const token = '#' + (hash >>> 0).toString(36);
  const occurrence = (collisions.get(token) ?? 0) + 1;
  collisions.set(token, occurrence);
  return occurrence === 1 ? token : token + '-' + occurrence;
}

export function getArchitecturePickerRows(libraryOptions) {
  const lookAlikes = new Map();
  const rows = libraryOptions.map(({ id, name, nodeCount, edgeCount, updatedAt }) => {
    const row = {
      id,
      name: name.replace(/\s+/g, ' ').trim(),
      serviceCount: nodeCount ?? 0,
      connectionCount: edgeCount ?? 0,
      editedAtLabel: '',
      idLabel: ''
    };
    const key = JSON.stringify([row.name, row.serviceCount, row.connectionCount]);
    if (!lookAlikes.has(key)) lookAlikes.set(key, []);
    lookAlikes.get(key).push({ row, updatedAt });
    return row;
  });

  const formatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  for (const group of lookAlikes.values()) {
    if (group.length < 2) continue;

    const byDisplayedTime = new Map();
    for (const { row, updatedAt } of group) {
      const timestamp = typeof updatedAt === 'string' ? Date.parse(updatedAt) : NaN;
      if (Number.isFinite(timestamp)) row.editedAtLabel = formatter.format(timestamp);

      const key = row.editedAtLabel;
      if (!byDisplayedTime.has(key)) byDisplayedTime.set(key, []);
      byDisplayedTime.get(key).push(row);
    }

    for (const [editedAtLabel, tiedRows] of byDisplayedTime) {
      if (editedAtLabel && tiedRows.length === 1) continue;
      // Escape whitespace and invisible characters so distinct IDs stay distinct on screen.
      const rowsById = new Map(tiedRows.map(row => [encodeURIComponent(row.id), row]));
      const ids = [...rowsById.keys()].sort();
      const compactIdCollisions = new Map();
      for (const [index, id] of ids.entries()) {
        // Any shared prefix is also shared by one of the neighbors in sorted order.
        const previous = ids[index - 1];
        const next = ids[index + 1];
        let prefix = id.slice(0, 8);
        while (prefix.length < id.length && (
          /%[\dA-F]?$/.test(prefix)
          || previous?.startsWith(prefix)
          || next?.startsWith(prefix)
        )) {
          if (prefix.length === MAX_ID_PREFIX_LENGTH) {
            prefix = compactIdLabel(id, compactIdCollisions);
            break;
          }
          prefix = id.slice(0, prefix.length + 1);
        }
        rowsById.get(id).idLabel = prefix;
      }
    }
  }
  return rows;
}
