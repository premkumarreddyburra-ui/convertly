export const KB = 1024;
export const MB = 1024 * 1024;

export function fmtBytes(b) {
  if (b == null || isNaN(b)) return '–';
  if (b < KB) return `${b} B`;
  if (b % MB === 0) return `${b / MB} MB`;
  if (b < MB) return `${(b / KB).toFixed(b < 10 * KB ? 1 : 0)} KB`;
  return `${(b / MB).toFixed(b < 10 * MB ? 2 : 1)} MB`;
}

export function baseName(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

export function ext(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Size presets. 'down' = reduce, 'up' = increase.
const IMG_DOWN = [10, 20, 30, 50, 100, 150, 200, 300, 500].map((k) => k * KB).concat([1, 2, 5].map((m) => m * MB));
const IMG_UP = [50, 100, 200, 300, 500].map((k) => k * KB).concat([1, 2, 5, 10, 20].map((m) => m * MB));
const VID_DOWN = [1, 2, 5, 8, 10, 15, 25, 50, 100, 200, 500].map((m) => m * MB);

export function sizePresets(inputSize, kind = 'image') {
  let down;
  if (kind === 'video') {
    const rel = [0.75, 0.5, 0.25].map((k) => Math.round((inputSize * k) / (0.1 * MB)) * 0.1 * MB).filter((s) => s >= 0.1 * MB);
    down = [...new Set([...VID_DOWN.filter((s) => s < inputSize * 0.95), ...rel])].sort((a, b) => a - b).slice(-6).reverse();
  } else {
    // Always offer the common form limits that are below the file size.
    down = IMG_DOWN.filter((s) => s < inputSize * 0.95).slice(-6).reverse();
  }
  const up = kind === 'video' ? [] : IMG_UP.filter((s) => s > inputSize * 1.1).slice(0, 6);
  const labels = { [10 * MB]: 'Discord', [25 * MB]: 'Email' };
  const mk = (s, dir) => ({ bytes: s, dir, label: `${dir === 'down' ? 'Under' : 'Up to'} ${fmtBytes(s)}`, hint: kind === 'video' ? labels[s] || '' : '' });
  return { down: down.map((s) => mk(s, 'down')), up: up.map((s) => mk(s, 'up')) };
}

export function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Could not read this image.'));
    img.src = src;
  });
}

export function canvasToBlob(canvas, type, quality) {
  return new Promise((res) => canvas.toBlob(res, type, quality));
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
