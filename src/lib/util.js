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

// Size presets shown for a given input size. Shows reduce options below the
// input and increase options above it, so the user can go either way.
const IMG_STEPS = [...[10, 20, 30, 50, 100, 150, 200, 300, 500].map((k) => k * KB), ...[1, 2, 5, 10].map((m) => m * MB)];
const VID_STEPS = [1, 2, 5, 8, 10, 15, 25, 50, 100, 200, 500].map((m) => m * MB);

export function sizePresets(inputSize, kind = 'image') {
  const steps = kind === 'video' ? VID_STEPS : IMG_STEPS;
  let down = steps.filter((s) => s < inputSize * 0.95);
  if (kind === 'video') {
    // add relative options so short clips still get useful choices
    const rel = [0.75, 0.5, 0.25].map((k) => Math.round((inputSize * k) / (0.1 * MB)) * 0.1 * MB).filter((s) => s >= 0.1 * MB);
    down = [...new Set([...down, ...rel])].sort((a, b) => a - b);
  }
  down = down.slice(-5);
  // Increase presets roughly 2x, 5x, 10x the input (e.g. 100 KB -> 200 KB, 500 KB, 1 MB)
  const mults = kind === 'video' ? [1.5, 2] : [2, 5, 10];
  const up = [...new Set(mults.map((m) => steps.find((s) => s >= inputSize * m)).filter(Boolean))];
  const labels = { [10 * MB]: 'Discord', [25 * MB]: 'Email', [8 * MB]: '' };
  const mk = (s, dir) => ({ bytes: s, dir, label: `${dir === 'down' ? 'Under' : 'Up to'} ${fmtBytes(s)}`, hint: kind === 'video' ? labels[s] || '' : '' });
  return { down: down.reverse().map((s) => mk(s, 'down')), up: up.map((s) => mk(s, 'up')) };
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
