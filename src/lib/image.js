import { loadImage, canvasToBlob } from './util.js';
import { encodeCanvas } from './encoders.js';
import { ssim, lumaOf } from './ssim.js';

// Engine switches (the benchmark page flips these to compare old vs new).
export const ENGINE = { mozjpeg: true, smartPick: true };

export const IMAGE_FORMATS = {
  jpg: { mime: 'image/jpeg', label: 'JPG', lossy: true },
  png: { mime: 'image/png', label: 'PNG', lossy: false },
  webp: { mime: 'image/webp', label: 'WEBP', lossy: true },
  avif: { mime: 'image/avif', label: 'AVIF', lossy: true },
};

// Decode any browser-readable image (JPG, PNG, WEBP, GIF first frame, BMP, SVG, AVIF…)
export const isHeic = (f) => /image\/hei[cf]/i.test(f.type) || /\.(heic|heif)$/i.test(f.name || '');

// iPhone HEIC/HEIF -> PNG blob (only Safari decodes HEIC natively)
export async function heicToBlob(file) {
  const { default: heic2any } = await import('heic2any');
  const out = await heic2any({ blob: file, toType: 'image/png' });
  return Array.isArray(out) ? out[0] : out;
}

export async function decodeImage(file) {
  if (isHeic(file)) file = await heicToBlob(file);
  const url = URL.createObjectURL(file);
  try {
    if ('createImageBitmap' in window && file.type !== 'image/svg+xml') {
      try { return await createImageBitmap(file); } catch { /* fall through */ }
    }
    return await loadImage(url);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// High-quality resample: halve repeatedly when shrinking a lot, to avoid aliasing.
export function drawScaled(src, w, h, background) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  let cur = src;
  let cw = src.width, ch = src.height;
  while (cw / 2 >= w && ch / 2 >= h) {
    const c = document.createElement('canvas');
    c.width = Math.round(cw / 2); c.height = Math.round(ch / 2);
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, c.width, c.height);
    cur = c; cw = c.width; ch = c.height;
  }
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const ctx = out.getContext('2d');
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, w, h); }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur, 0, 0, w, h);
  return out;
}

// Resampled pixels are cached per (image, scale, background) so the quality search
// only re-encodes. Shrunk images get a light sharpen to restore crispness.
const prepCache = new WeakMap();
function prepare(src, scale, fmt) {
  let m = prepCache.get(src);
  if (!m) prepCache.set(src, (m = new Map()));
  const key = `${scale.toFixed(4)}|${fmt === 'jpg' || fmt === 'avif' ? 'w' : 'a'}`;
  if (!m.has(key)) {
    const c = drawScaled(src, src.width * scale, src.height * scale, fmt === 'jpg' ? '#ffffff' : null);
    if (ENGINE.smartPick && scale < 0.95) sharpen(c, 0.22);
    m.set(key, { canvas: c, data: c.getContext('2d').getImageData(0, 0, c.width, c.height) });
  }
  return m.get(key);
}

async function encode(src, scale, fmt, q, fast = false) {
  const p = prepare(src, scale, fmt);
  let blob;
  if (fmt === 'jpg' && (!ENGINE.mozjpeg || fast)) blob = await canvasToBlob(p.canvas, 'image/jpeg', q);
  else blob = await encodeCanvas(p.canvas, fmt, q, p.data);
  return { blob, width: p.canvas.width, height: p.canvas.height, quality: q, scale };
}

// Quality score of an encoded result vs the source, compared at a common size.
// Compare at (up to) the real display size, so detail lost by shrinking the
// image is visible to the score; a small compare size hides it and over-prefers downscaling.
const EVAL = 1024;
const refCache = new WeakMap();
function evalSize(src) { const k = Math.min(1, EVAL / Math.max(src.width, src.height)); return [Math.max(8, Math.round(src.width * k)), Math.max(8, Math.round(src.height * k))]; }
function lumaAt(img, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
  x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
  return lumaOf(x.getImageData(0, 0, w, h));
}
export async function scoreBlob(src, blob) {
  const [w, h] = evalSize(src);
  if (!refCache.has(src)) refCache.set(src, lumaAt(drawScaled(src, w * 2, h * 2), w, h));
  const bmp = await createImageBitmap(blob);
  // decode at full result size, then sample down the same way as the reference
  const big = document.createElement('canvas'); big.width = w * 2; big.height = h * 2;
  const bx = big.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(bmp, 0, 0, w * 2, h * 2);
  return ssim(refCache.get(src), lumaAt(big, w, h), w, h);
}

// Largest quality at this scale whose output fits under target.
async function bestQualityUnder(src, scale, fmt, target, fast = false) {
  let lo = 0.05, hi = 0.95, best = null;
  const top = await encode(src, scale, fmt, hi, fast);
  if (top.blob.size <= target) return top;
  for (let i = 0; i < 6; i++) {
    const mid = (lo + hi) / 2;
    const r = await encode(src, scale, fmt, mid, fast);
    if (r.blob.size <= target) { best = r; lo = mid; } else hi = mid;
  }
  return best;
}

// Pad a JPEG with COM segments so it reaches an exact byte size (pixels untouched).
async function padJpeg(blob, target) {
  const extra = target - blob.size;
  if (extra < 4) return blob;
  const buf = new Uint8Array(await blob.arrayBuffer());
  const parts = [buf.slice(0, 2)];
  let left = extra;
  while (left >= 4) {
    const payload = Math.min(65533, left - 4);
    const seg = new Uint8Array(payload + 4);
    seg[0] = 0xff; seg[1] = 0xfe;
    seg[2] = ((payload + 2) >> 8) & 0xff; seg[3] = (payload + 2) & 0xff;
    parts.push(seg);
    left -= payload + 4;
  }
  parts.push(buf.slice(2));
  return new Blob(parts, { type: 'image/jpeg' });
}

/**
 * Process an image.
 * opts: { format, targetBytes?, maxDim?, scalePct?, exact? }
 * - No target: best quality (q 0.9) at requested dimensions.
 * - Target below current size: keep dimensions while quality stays high, then shrink dimensions.
 * - Target above current size: max quality, then upscale dimensions to approach target, then pad (JPG) to hit it exactly.
 */
export async function processImage(file, opts, onProgress = () => {}) {
  const src = await decodeImage(file);
  const fmt = opts.format;
  let base = 1;
  if (opts.scalePct && opts.scalePct !== 100) base = opts.scalePct / 100;
  if (opts.maxDim) base = Math.min(base, opts.maxDim / Math.max(src.width, src.height));

  const target = opts.targetBytes;
  let r;
  if (opts.fixed) {
    // Exact pixel size (forms): only quality changes; pad up to the minimum size.
    r = (target && (await bestQualityUnder(src, 1, 'jpg', target))) || (await encode(src, 1, 'jpg', 0.05));
    if (opts.minBytes && r.blob.size < opts.minBytes) r = { ...r, blob: await padJpeg(r.blob, opts.minBytes) };
    onProgress(1);
    return { ...r, srcWidth: src.width, srcHeight: src.height };
  }
  if (!target && opts.sharpen) {
    // Upscale: high-quality resample + light unsharp mask, top quality.
    onProgress(0.3);
    const c = drawScaled(src, src.width * base, src.height * base, fmt === 'jpg' ? '#ffffff' : null);
    sharpen(c, opts.sharpen);
    onProgress(0.8);
    const f = IMAGE_FORMATS[fmt];
    r = { blob: await encodeCanvas(c, fmt, 0.95), width: c.width, height: c.height, quality: 0.95, scale: base };
  } else if (!target) {
    onProgress(0.5);
    r = await encode(src, base, fmt, fmt === 'jpg' && ENGINE.mozjpeg ? 0.85 : 0.9); // MozJPEG q85 ≈ visually lossless
  } else if (!IMAGE_FORMATS[fmt].lossy) {
    // PNG: only dimensions change size.
    r = await fitByScale(src, fmt, target, base, onProgress, !!opts.grow);
  } else {
    const probe = await encode(src, base, fmt, 0.95);
    if (probe.blob.size > target) {
      if (ENGINE.smartPick) {
        // Try several resolutions, each at the highest quality that fits, and keep the
        // one that measures closest to the original (SSIM). Stops once it gets worse.
        const scales = [1, 0.85, 0.72, 0.6, 0.5, 0.42, 0.35, 0.28, 0.22, 0.17, 0.12, 0.08, 0.05];
        let bestScore = -1, worse = 0;
        for (let i = 0; i < scales.length; i++) {
          onProgress((i + 1) / scales.length);
          // Pick the resolution with the fast built-in JPEG encoder, then do the final
          // encode with MozJPEG at that resolution (it fits more quality in the same KB).
          const fast = fmt === 'jpg' && ENGINE.mozjpeg;
          const cand = await bestQualityUnder(src, base * scales[i], fmt, target, fast);
          if (!cand) continue;
          if (cand.quality >= 0.9 && !r) { r = cand; break; } // already near-lossless at full size
          // Keep full resolution while quality is still good; shrink only as a last resort.
          if (i === 0 && cand.quality >= 0.5) { r = cand; break; }
          const score = await scoreBlob(src, cand.blob);
          // A smaller size must be clearly better to win (ties keep the larger image).
          if (score > bestScore + (r ? 0.004 : 0)) { bestScore = score; r = { ...cand, score }; worse = 0; }
          else if (++worse >= 2) break;
        }
        if (r && fmt === 'jpg' && ENGINE.mozjpeg) r = (await bestQualityUnder(src, r.scale, fmt, target)) || r;
      } else {
        // Legacy: keep resolution while quality >= 0.5
        const scales = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.22, 0.15, 0.1, 0.06];
        for (let i = 0; i < scales.length; i++) {
          onProgress((i + 1) / scales.length);
          const cand = await bestQualityUnder(src, base * scales[i], fmt, target);
          if (cand && (cand.quality >= 0.5 || i === scales.length - 1)) { r = cand; break; }
          if (cand && !r) r = cand;
        }
      }
      r = r || (await encode(src, base * 0.05, fmt, 0.3));
    } else if (!opts.grow) {
      // Already under the target at top quality: never enlarge when compressing.
      r = probe;
    } else {
      // Increase: upscale until close to target at top quality.
      r = probe;
      let lo = 1, hi = 1;
      while (hi < 8) {
        hi *= 1.6;
        const t = await encode(src, base * hi, fmt, 0.95);
        if (t.blob.size > target) break;
        r = t; lo = hi;
      }
      for (let i = 0; i < 6; i++) {
        onProgress(0.5 + i / 12);
        const mid = (lo + hi) / 2;
        const t = await encode(src, base * mid, fmt, 0.95);
        if (t.blob.size <= target) { r = t; lo = mid; } else hi = mid;
      }
    }
    if (opts.exact !== false && fmt === 'jpg' && r.blob.size < target && opts.pad) {
      r = { ...r, blob: await padJpeg(r.blob, target) };
    }
  }
  onProgress(1);
  return { ...r, srcWidth: src.width, srcHeight: src.height };
}

// PNG to a KB target. Like TinyPNG: first reduce colours (palette quantisation,
// visually near-identical) at full size; only shrink dimensions if that's not enough.
let upng = null;
async function pngQuant(src, scale, colors) {
  if (!upng) upng = import('upng-js').then((m) => m.default || m);
  const U = await upng;
  const p = prepare(src, scale, 'png');
  const buf = U.encode([p.data.data.buffer.slice(0)], p.canvas.width, p.canvas.height, colors);
  return { blob: new Blob([buf], { type: 'image/png' }), width: p.canvas.width, height: p.canvas.height, quality: colors / 256, scale };
}

async function fitByScale(src, fmt, target, base, onProgress, grow = false) {
  const first = await encode(src, base, fmt);
  if (first.blob.size <= target && !grow) return first;
  if (fmt === 'png' && first.blob.size > target) {
    for (const colors of [256, 128, 64]) {
      onProgress(colors === 256 ? 0.2 : colors === 128 ? 0.35 : 0.5);
      const q = await pngQuant(src, base, colors);
      if (q.blob.size <= target) return q;
    }
    // Still too big: keep 256 colours and shrink dimensions just enough.
    let lo = 0.05, hi = 1, best = null;
    for (let i = 0; i < 8; i++) {
      onProgress(0.5 + i / 16);
      const mid = (lo + hi) / 2;
      const t = await pngQuant(src, base * mid, 256);
      if (t.blob.size <= target) { best = t; lo = mid; } else hi = mid;
    }
    return best || pngQuant(src, base * 0.05, 64);
  }
  let lo = 0.02, hi = grow ? 6 : 1, best = null;
  if (first.blob.size <= target) { best = first; lo = 1; } else hi = 1;
  for (let i = 0; i < 9; i++) {
    onProgress(i / 9);
    const mid = (lo + hi) / 2;
    const t = await encode(src, base * mid, fmt);
    if (t.blob.size <= target) { best = t; lo = mid; } else hi = mid;
  }
  return best || encode(src, base * 0.02, fmt);
}

// Unsharp mask (3x3 box blur based). amount ~0.3–0.8
function sharpen(canvas, amount) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const s = img.data, o = new Uint8ClampedArray(s);
  const row = w * 4;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * row + x * 4;
      for (let c = 0; c < 3; c++) {
        const k = i + c;
        const blur = (s[k - row - 4] + s[k - row] + s[k - row + 4] + s[k - 4] + s[k] + s[k + 4] + s[k + row - 4] + s[k + row] + s[k + row + 4]) / 9;
        o[k] = s[k] + amount * (s[k] - blur);
      }
    }
  }
  img.data.set(o);
  ctx.putImageData(img, 0, 0);
}
