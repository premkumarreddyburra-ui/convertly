import { PDFDocument, degrees } from 'pdf-lib';
import { openPdf, renderPage } from './pdf.js';

let uid = 0;

// Load page thumbnails for all files.
export async function loadPages(files, onProgress) {
  const pages = [];
  const sources = [];
  for (let f = 0; f < files.length; f++) {
    const bytes = new Uint8Array(await files[f].arrayBuffer());
    sources.push(bytes);
    const doc = await openPdf(files[f]);
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const scale = 150 / p.getViewport({ scale: 1 }).width;
      const { canvas } = await renderPage(doc, i, scale);
      pages.push({ key: ++uid, file: f, index: i - 1, rot: 0, thumb: canvas.toDataURL('image/jpeg', 0.7), label: `${files.length > 1 ? `F${f + 1}·` : ''}${i}` });
      onProgress?.(i / doc.numPages);
    }
  }
  return { pages, sources };
}

async function build(sources, pages) {
  const out = await PDFDocument.create();
  const docs = await Promise.all(sources.map((b) => PDFDocument.load(b, { ignoreEncryption: true })));
  for (const p of pages) {
    const [cp] = await out.copyPages(docs[p.file], [p.index]);
    if (p.rot) cp.setRotation(degrees((cp.getRotation().angle + p.rot) % 360));
    out.addPage(cp);
  }
  return new Blob([await out.save()], { type: 'application/pdf' });
}

// mode 'one' => single PDF; 'each' => one PDF per page
export async function organizePdf(sources, pages, mode, onProgress) {
  if (mode === 'one') { const b = await build(sources, pages); onProgress?.(1); return [{ blob: b, suffix: '' }]; }
  const out = [];
  for (let i = 0; i < pages.length; i++) {
    out.push({ blob: await build(sources, [pages[i]]), suffix: `-page-${String(i + 1).padStart(3, '0')}` });
    onProgress?.((i + 1) / pages.length);
  }
  return out;
}
