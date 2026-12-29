// Bound both the renderer and output bitmap even when users drag nodes far apart.
export function pngDimensions({ w, h }) {
  const scale = Math.min(3, 4096 / Math.max(w, h));
  return {
    maxWidth: Math.max(1, Math.ceil(w * scale)),
    maxHeight: Math.max(1, Math.ceil(h * scale))
  };
}

export async function topologyPng(cy, { dark, sample, filtered }) {
  const visible = cy.elements(':visible');
  if (!visible.nodes().length) throw new Error('No visible resources');
  const bounds = visible.boundingBox();
  const background = dark ? '#111e24' : '#f8fafc';
  const blob = await cy.png({
    output: 'blob-promise', full: true, bg: background, ...pngDimensions(bounds)
  });
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(640, bitmap.width + 96);
  canvas.height = bitmap.height + 144;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, (canvas.width - bitmap.width) / 2, 48);
  bitmap.close();
  ctx.fillStyle = dark ? '#a7bdc4' : '#4d626b';
  ctx.font = '600 20px sans-serif';
  const title = sample ? 'Sample topology' : 'AWS topology';
  ctx.fillText(`awsome   /   ${title}${filtered ? '   /   Filtered' : ''}`, 48, canvas.height - 36);
  return new Promise((resolve, reject) => canvas.toBlob(result => {
    if (result) resolve(result);
    else reject(new Error('Could not encode the topology image.'));
  }, 'image/png'));
}
