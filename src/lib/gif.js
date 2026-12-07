import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { parseGIF, decompressFrames } from 'gifuct-js';
import { decodeImage, drawScaled } from './image.js';
import { canvasToBlob } from './util.js';

// Images -> (animated) GIF
export async function imagesToGif(files, { width = 600, delay = 500, loop = true }, onProgress) {
  const imgs = [];
  for (const f of files) imgs.push(await decodeImage(f));
  const first = imgs[0];
  const w = Math.min(width, first.width);
  const h = Math.round((first.height / first.width) * w);
  const gif = GIFEncoder();
  imgs.forEach((img, i) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    const k = Math.min(w / img.width, h / img.height);
    const s = drawScaled(img, img.width * k, img.height * k);
    ctx.drawImage(s, (w - s.width) / 2, (h - s.height) / 2);
    const { data } = ctx.getImageData(0, 0, w, h);
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, w, h, { palette, delay, repeat: loop ? 0 : -1 });
    onProgress?.((i + 1) / imgs.length);
  });
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}

// GIF -> frames rendered to full canvases
export async function gifFrames(file) {
  const gif = parseGIF(await file.arrayBuffer());
  const frames = decompressFrames(gif, true);
  const W = gif.lsd.width, H = gif.lsd.height;
  const full = document.createElement('canvas');
  full.width = W; full.height = H;
  const fctx = full.getContext('2d');
  const patch = document.createElement('canvas');
  const pctx = patch.getContext('2d');
  const out = [];
  for (const fr of frames) {
    const { width, height, top, left } = fr.dims;
    patch.width = width; patch.height = height;
    const id = pctx.createImageData(width, height);
    id.data.set(fr.patch);
    pctx.putImageData(id, 0, 0);
    const before = fr.disposalType === 3 ? fctx.getImageData(0, 0, W, H) : null;
    fctx.drawImage(patch, left, top);
    const snap = document.createElement('canvas');
    snap.width = W; snap.height = H;
    snap.getContext('2d').drawImage(full, 0, 0);
    out.push({ canvas: snap, delay: fr.delay });
    if (fr.disposalType === 2) fctx.clearRect(left, top, width, height);
    else if (before) fctx.putImageData(before, 0, 0);
  }
  return out;
}

export async function gifToImages(file, { format = 'png', which = 'first' }, onProgress) {
  const frames = await gifFrames(file);
  const mime = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[format];
  const pick = which === 'all' ? frames : [frames[0]];
  const out = [];
  for (let i = 0; i < pick.length; i++) {
    let c = pick[i].canvas;
    if (format === 'jpg') c = drawScaled(c, c.width, c.height, '#fff');
    out.push({ blob: await canvasToBlob(c, mime, 0.92), name: `frame-${String(i + 1).padStart(3, '0')}.${format}` });
    onProgress?.((i + 1) / pick.length);
  }
  return { files: out, total: frames.length };
}
