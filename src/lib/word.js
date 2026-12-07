import { Document, Packer, Paragraph, TextRun, ImageRun, PageBreak, HeadingLevel } from 'docx';
import mammoth from 'mammoth';
import { extractText, renderPage } from './pdf.js';
import { canvasToBlob } from './util.js';

// PDF -> DOCX. mode 'text' = editable text; 'exact' = each page as an image (keeps look).
export async function pdfToWord(file, { mode = 'text' }, onProgress) {
  const { pages, doc } = await extractText(file);
  const children = [];
  if (mode === 'exact' || pages.every((p) => p.length === 0)) {
    for (let i = 1; i <= doc.numPages; i++) {
      const { canvas, wPt, hPt } = await renderPage(doc, i, 2);
      const data = new Uint8Array(await (await canvasToBlob(canvas, 'image/jpeg', 0.9)).arrayBuffer());
      const maxW = 600; // ~6.25in at 96dpi
      const w = maxW, h = Math.round((hPt / wPt) * maxW);
      children.push(new Paragraph({ children: [new ImageRun({ data, type: 'jpg', transformation: { width: w, height: h } })] }));
      if (i < doc.numPages) children.push(new Paragraph({ children: [new PageBreak()] }));
      onProgress?.(i / doc.numPages);
    }
  } else {
    const sizes = pages.flat().map((l) => l.size).sort((a, b) => a - b);
    const body = sizes[Math.floor(sizes.length / 2)] || 11;
    pages.forEach((lines, pi) => {
      let prevY = null;
      let para = [];
      const flush = (heading) => {
        if (!para.length) return;
        const text = para.join(' ').replace(/\s+/g, ' ').trim();
        children.push(new Paragraph({ heading, spacing: { after: 120 }, children: [new TextRun({ text, size: Math.round((heading ? Math.min(32, body * 1.6) : body) * 2) })] }));
        para = [];
      };
      for (const l of lines) {
        const isHeading = l.size > body * 1.25;
        const gap = prevY == null ? 0 : prevY - l.y;
        if (isHeading) { flush(); para.push(l.text); flush(HeadingLevel.HEADING_2); }
        else { if (gap > l.size * 1.8) flush(); para.push(l.text); }
        prevY = l.y;
      }
      flush();
      if (pi < pages.length - 1) children.push(new Paragraph({ children: [new PageBreak()] }));
      onProgress?.((pi + 1) / pages.length);
    });
  }
  const d = new Document({ sections: [{ children }] });
  return Packer.toBlob(d);
}

// DOCX -> PDF via HTML render.
export async function wordToPdf(file, onProgress) {
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  onProgress?.(0.3);
  const { default: html2pdf } = await import('html2pdf.js');
  const el = document.createElement('div');
  el.className = 'docx-render';
  el.innerHTML = html;
  const blob = await html2pdf()
    .set({ margin: [15, 15, 15, 15], image: { type: 'jpeg', quality: 0.95 }, html2canvas: { scale: 2, useCORS: true }, jsPDF: { unit: 'mm', format: 'a4' }, pagebreak: { mode: ['css', 'legacy'] } })
    .from(el)
    .outputPdf('blob');
  onProgress?.(1);
  return blob;
}
