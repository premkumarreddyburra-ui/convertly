import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { jsPDF } from 'jspdf';
import { canvasToBlob } from './util.js';
import { encodeCanvas } from './encoders.js';
import { decodeImage, drawScaled } from './image.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function openPdf(file) {
  const data = new Uint8Array(await file.arrayBuffer());
  return pdfjs.getDocument({ data }).promise;
}

export async function renderPage(doc, n, scale) {
  const page = await doc.getPage(n);
  const vp = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const base = page.getViewport({ scale: 1 });
  return { canvas: c, wPt: base.width, hPt: base.height };
}

export async function firstPagePreview(file, scale = 1.5) {
  const doc = await openPdf(file);
  const { canvas } = await renderPage(doc, 1, scale);
  return URL.createObjectURL(await canvasToBlob(canvas, 'image/jpeg', 0.9));
}

// PDF -> JPG/PNG pages
export async function pdfToImages(file, { format = 'jpg', dpi = 150 }, onProgress) {
  const doc = await openPdf(file);
  const out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const { canvas } = await renderPage(doc, i, dpi / 72);
    const blob = await canvasToBlob(canvas, format === 'png' ? 'image/png' : 'image/jpeg', 0.92);
    out.push({ blob, name: `page-${String(i).padStart(3, '0')}.${format}` });
    onProgress?.(i / doc.numPages);
  }
  return out;
}

// Images -> PDF
export async function imagesToPdf(files, { pageSize = 'fit', margin = 0 }, onProgress) {
  let pdf;
  for (let i = 0; i < files.length; i++) {
    const img = await decodeImage(files[i]);
    let c = drawScaled(img, img.width, img.height, '#fff');
    const data = c.toDataURL('image/jpeg', 0.92);
    let pw, ph;
    if (pageSize === 'a4') { pw = 595.28; ph = 841.89; if (img.width > img.height) [pw, ph] = [ph, pw]; }
    else { pw = img.width * 0.75; ph = img.height * 0.75; }
    const orient = pw > ph ? 'l' : 'p';
    if (!pdf) pdf = new jsPDF({ unit: 'pt', format: [pw, ph], orientation: orient, compress: true });
    else pdf.addPage([pw, ph], orient);
    const m = pageSize === 'a4' ? margin : 0;
    const k = Math.min((pw - 2 * m) / img.width, (ph - 2 * m) / img.height);
    const w = img.width * k, h = img.height * k;
    pdf.addImage(data, 'JPEG', (pw - w) / 2, (ph - h) / 2, w, h, undefined, 'FAST');
    onProgress?.((i + 1) / files.length);
  }
  return pdf.output('blob');
}

// Rebuild a PDF from page images at a given scale/quality.
async function buildRasterPdf(pages, q, fast = false) {
  let pdf;
  for (const p of pages) {
    const orient = p.wPt > p.hPt ? 'l' : 'p';
    if (!pdf) pdf = new jsPDF({ unit: 'pt', format: [p.wPt, p.hPt], orientation: orient, compress: true });
    else pdf.addPage([p.wPt, p.hPt], orient);
    let jpgBlob;
    if (fast) jpgBlob = await canvasToBlob(p.canvas, 'image/jpeg', q);
    else {
      p.data ||= p.canvas.getContext('2d').getImageData(0, 0, p.canvas.width, p.canvas.height);
      jpgBlob = await encodeCanvas(p.canvas, 'jpg', q, p.data); // MozJPEG
    }
    pdf.addImage(new Uint8Array(await jpgBlob.arrayBuffer()), 'JPEG', 0, 0, p.wPt, p.hPt, undefined, 'NONE');
  }
  return pdf.output('blob');
}

/**
 * Compress (or enlarge) a PDF to a target size by re-rendering pages as JPEGs.
 * Phase 1 picks the render resolution quickly with the browser encoder;
 * phase 2 re-encodes at that resolution with MozJPEG, which fits more quality in the same KB.
 */
export async function resizePdf(file, { targetBytes }, onProgress) {
  const doc = await openPdf(file);
  const render = async (sc) => { const ps = []; for (let i = 1; i <= doc.numPages; i++) ps.push(await renderPage(doc, i, sc)); return ps; };
  if (!targetBytes) { const ps = await render(2); onProgress?.(1); return buildRasterPdf(ps, 0.8); }
  const scales = targetBytes > file.size ? [3, 2.5, 2] : [2, 1.6, 1.3, 1.1, 0.9, 0.75, 0.6, 0.5, 0.4];
  let pick = null, fallback = null;
  for (let si = 0; si < scales.length && !pick; si++) {
    const pages = await render(scales[si]);
    let lo = 0.1, hi = 0.95, bestQ = null;
    if ((await buildRasterPdf(pages, hi, true)).size <= targetBytes) bestQ = hi;
    else for (let k = 0; k < 6; k++) {
      const mid = (lo + hi) / 2;
      if ((await buildRasterPdf(pages, mid, true)).size <= targetBytes) { bestQ = mid; lo = mid; } else hi = mid;
    }
    onProgress?.(((si + 1) / scales.length) * 0.7);
    if (bestQ != null && bestQ >= 0.3) pick = { pages, q: bestQ };
    else if (bestQ != null && !fallback) fallback = { pages, q: bestQ };
    else if (bestQ == null && fallback) pick = fallback;
  }
  pick ||= fallback;
  if (!pick) return buildRasterPdf(await render(0.3), 0.3);
  // Phase 2: MozJPEG at the chosen resolution, quality searched upward from the fast result.
  let best = await buildRasterPdf(pick.pages, pick.q);
  if (best.size > targetBytes) best = await buildRasterPdf(pick.pages, pick.q * 0.85);
  let lo = pick.q, hi = 0.95;
  for (let k = 0; k < 4; k++) {
    const mid = (lo + hi) / 2;
    const b = await buildRasterPdf(pick.pages, mid);
    if (b.size <= targetBytes) { best = b; lo = mid; } else hi = mid;
    onProgress?.(0.7 + (k + 1) * 0.075);
  }
  return best;
}

// Extract text lines per page for PDF -> Word.
export async function extractText(file) {
  const doc = await openPdf(file);
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const lines = [];
    let cur = null;
    for (const it of tc.items) {
      if (!('str' in it)) continue;
      const y = Math.round(it.transform[5]);
      const size = Math.hypot(it.transform[2], it.transform[3]);
      if (!cur || Math.abs(cur.y - y) > size * 0.5) {
        if (cur) lines.push(cur);
        cur = { y, text: it.str, size };
      } else {
        cur.text += (cur.text.endsWith(' ') || it.str.startsWith(' ') ? '' : ' ') + it.str;
        cur.size = Math.max(cur.size, size);
      }
      if (it.hasEOL) { lines.push(cur); cur = null; }
    }
    if (cur) lines.push(cur);
    pages.push(lines.filter((l) => l.text.trim()));
  }
  return { pages, doc };
}

// Grow a PDF to an exact size by inserting comment lines before "startxref"
// (comments are ignored by readers and object offsets stay valid).
export async function padPdf(blob, target) {
  const extra = target - blob.size;
  if (extra < 4) return blob;
  const buf = new Uint8Array(await blob.arrayBuffer());
  const tail = new TextDecoder('latin1').decode(buf.subarray(Math.max(0, buf.length - 2048)));
  const at = tail.lastIndexOf('startxref');
  if (at < 0) return blob;
  const cut = buf.length - (tail.length - at);
  const pad = new Uint8Array(extra).fill(0x20);
  for (let i = 0; i < extra; i += 80) pad[i] = 0x25; // '%'
  for (let i = 79; i < extra; i += 80) pad[i] = 0x0a;
  pad[extra - 1] = 0x0a;
  return new Blob([buf.subarray(0, cut), pad, buf.subarray(cut)], { type: 'application/pdf' });
}
