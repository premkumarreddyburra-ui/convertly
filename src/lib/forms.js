// Photo & signature presets for online application forms.
// Generic sizes commonly asked for; always check the exact rule on the form you're filling.
export const FORM_PRESETS = [
  { id: 'photo-35x45', label: 'Photo 3.5 × 4.5 cm', w: 413, h: 531, min: 20, max: 50, kind: 'photo' },
  { id: 'photo-200x230', label: 'Photo 200 × 230 px', w: 200, h: 230, min: 20, max: 50, kind: 'photo' },
  { id: 'photo-2in', label: 'Photo 2 × 2 in (600 px)', w: 600, h: 600, min: 30, max: 100, kind: 'photo' },
  { id: 'sign-140x60', label: 'Signature 140 × 60 px', w: 140, h: 60, min: 10, max: 20, kind: 'sign' },
  { id: 'sign-350x150', label: 'Signature 3.5 × 1.5 cm', w: 413, h: 177, min: 10, max: 30, kind: 'sign' },
  { id: 'custom', label: 'Custom size', w: 300, h: 400, min: 10, max: 50, kind: 'photo' },
];

/**
 * Draw `img` cropped (cover) into w×h.
 * zoom >= 1; ox, oy in [-1, 1] pan the crop window across the spare area.
 */
export function renderCrop(img, { w, h, zoom = 1, ox = 0, oy = 0, whiten = false }) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  const s = Math.max(w / img.width, h / img.height) * zoom;
  const dw = img.width * s, dh = img.height * s;
  const sx = dw - w, sy = dh - h;
  const x = -sx / 2 - (ox * sx) / 2, y = -sy / 2 - (oy * sy) / 2;
  ctx.imageSmoothingQuality = 'high';
  // step down for big reductions (sharper small photos)
  let src = img, cw = img.width, ch = img.height;
  while (cw / 2 >= dw && ch / 2 >= dh) {
    const t = document.createElement('canvas');
    t.width = Math.round(cw / 2); t.height = Math.round(ch / 2);
    const tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(src, 0, 0, t.width, t.height);
    src = t; cw = t.width; ch = t.height;
  }
  ctx.drawImage(src, x, y, dw, dh);
  if (whiten) whitenBackground(ctx, w, h);
  return c;
}

// Turn grey/yellow paper white and darken the ink. Good for scanned signatures.
function whitenBackground(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h);
  const p = d.data;
  let sum = 0;
  for (let i = 0; i < p.length; i += 4) sum += 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
  const mean = sum / (p.length / 4);
  const paper = Math.min(235, mean * 0.92);
  for (let i = 0; i < p.length; i += 4) {
    const l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    if (l >= paper) { p[i] = p[i + 1] = p[i + 2] = 255; }
    else {
      const k = Math.max(0, (l / paper) ** 1.6); // darken ink smoothly
      p[i] *= k; p[i + 1] *= k; p[i + 2] *= k;
    }
  }
  ctx.putImageData(d, 0, 0);
}
