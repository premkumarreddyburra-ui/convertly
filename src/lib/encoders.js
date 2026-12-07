// Image encoders. JPG uses MozJPEG (WASM): ~10–20% smaller than the browser's
// built-in encoder at the same visual quality. AVIF uses libaom (WASM).
import { canvasToBlob } from './util.js';

let moz = null;
async function mozEncode(imageData, q) {
  if (!moz) moz = import('@jsquash/jpeg/encode.js').then((m) => m.default);
  const encode = await moz;
  const buf = await encode(imageData, {
    quality: Math.round(Math.max(1, Math.min(100, q * 100))),
    progressive: true,
    optimize_coding: true,
    trellis_multipass: false,
    trellis_opt_zero: true,
    trellis_opt_table: true,
    quant_table: 3, // ImageMagick table, tuned for photos
    auto_subsample: true, // 4:2:0 for most photos, keeps colour edges when needed
  });
  return new Blob([buf], { type: 'image/jpeg' });
}

let avif = null;
async function avifEncode(imageData, q) {
  if (!avif) avif = import('@jsquash/avif/encode.js').then((m) => m.default);
  const encode = await avif;
  const buf = await encode(imageData, { quality: Math.round(q * 100), speed: 8, enableSharpYUV: true });
  return new Blob([buf], { type: 'image/avif' });
}

let webpWasm = null;
async function webpEncode(imageData, q) {
  if (!webpWasm) webpWasm = import('@jsquash/webp/encode.js').then((m) => m.default);
  const encode = await webpWasm;
  const buf = await encode(imageData, { quality: Math.round(Math.max(1, Math.min(100, q * 100))), method: 4 });
  return new Blob([buf], { type: 'image/webp' });
}

// Safari can't make WebP from a canvas: it silently returns a PNG instead,
// which ignores quality. Detect that once and use the WASM encoder there.
let nativeWebp = null;
function canNativeWebp() {
  if (nativeWebp === null) {
    try { const c = document.createElement('canvas'); c.width = c.height = 2; nativeWebp = c.toDataURL('image/webp', 0.5).startsWith('data:image/webp'); } catch { nativeWebp = false; }
    if (!nativeWebp) console.warn('[Convertly] Browser cannot encode WebP; using the WASM WebP encoder.');
  }
  return nativeWebp;
}

let mozBroken = false;
export async function encodeCanvas(canvas, fmt, q, imageData) {
  if (fmt === 'jpg' && !mozBroken) {
    try {
      return await mozEncode(imageData || canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height), q);
    } catch (e) { console.warn('[Convertly] MozJPEG unavailable, using browser encoder', e); mozBroken = true; }
  }
  if (fmt === 'webp' && !canNativeWebp()) return webpEncode(imageData || canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height), q);
  if (fmt === 'avif') return avifEncode(imageData || canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height), q);
  const mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[fmt];
  const blob = await canvasToBlob(canvas, mime, fmt === 'png' ? undefined : q);
  if (blob && blob.type !== mime) console.warn(`[Convertly] Browser returned ${blob.type} instead of ${mime}`);
  return blob;
}
