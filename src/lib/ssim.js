// Structural similarity (SSIM) on luminance, 8×8 windows. 1 = identical.
// Used to pick the resolution/quality mix that looks best at a given file size.
export function lumaOf(imageData) {
  const d = imageData.data, n = d.length / 4, y = new Float32Array(n);
  for (let i = 0; i < n; i++) y[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  return y;
}
export function ssim(a, b, w, h) {
  const C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2, W = 8;
  let total = 0, count = 0;
  for (let y = 0; y + W <= h; y += 4) {
    for (let x = 0; x + W <= w; x += 4) {
      let ma = 0, mb = 0;
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const k = (y + j) * w + x + i; ma += a[k]; mb += b[k]; }
      ma /= 64; mb /= 64;
      let va = 0, vb = 0, cov = 0;
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
        const k = (y + j) * w + x + i, da = a[k] - ma, db = b[k] - mb;
        va += da * da; vb += db * db; cov += da * db;
      }
      va /= 63; vb /= 63; cov /= 63;
      total += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
      count++;
    }
  }
  return total / count;
}
