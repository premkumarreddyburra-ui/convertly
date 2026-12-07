import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import CompareSlider from './CompareSlider.jsx';
import SizeTarget from './SizeTarget.jsx';
import { fmtBytes, baseName, download } from '../lib/util.js';
import { processImage, IMAGE_FORMATS, isHeic, heicToBlob, decodeImage } from '../lib/image.js';
import { FORM_PRESETS, renderCrop } from '../lib/forms.js';
import FormCrop from './FormCrop.jsx';
import PageGrid from './PageGrid.jsx';

const VIDEO_OUT = { mp4: 'MP4 (H.264)', webm: 'WEBM (VP8)', mov: 'MOV', mkv: 'MKV', avi: 'AVI', mp3: 'MP3 (audio only)' };
const sizeUpDefault = (n) => [50, 100, 200, 300, 500, 1024, 2048, 5120, 10240].map((k) => k * 1024).find((s) => s > n * 1.1) || n * 2;
const url = (b) => URL.createObjectURL(b);
const fmtFromMime = (m) => (m === 'image/png' ? 'png' : m === 'image/webp' ? 'webp' : 'jpg');

function defaults(tool) {
  switch (tool.id) {
    case 'compress-image': return { format: 'keep', target: null, scalePct: 100, pad: true };
    case 'resize-image': return { format: 'keep', target: null, scalePct: 100, pad: true, dir: 'down' };
    case 'upscale-image': return { format: 'keep', target: null, scalePct: 200, sharpen: 0.5 };
    case 'resize-pdf': return { target: null, dir: 'down' };
    case 'convert-image': return { format: 'png', target: null, scalePct: 100, pad: true };
    case 'heic-to-jpg': return { format: 'jpg', target: null, scalePct: 100, pad: true };
    case 'form-photo': { const p = FORM_PRESETS[0]; return { preset: p.id, w: p.w, h: p.h, min: p.min, max: p.max, zoom: 1, ox: 0, oy: 0, whiten: false }; }
    case 'merge-pdf': case 'organize-pdf': return { out: 'one' };
    case 'split-pdf': return { out: 'each' };
    case 'compress-pdf': return { target: null };
    case 'pdf-to-jpg': return { format: 'jpg', dpi: 150 };
    case 'jpg-to-pdf': return { pageSize: 'fit' };
    case 'pdf-to-word': return { mode: 'text' };
    case 'image-to-gif': return { width: 600, delay: 500, loop: true };
    case 'gif-to-image': return { format: 'png', which: 'first' };
    case 'video-to-gif': return { start: 0, duration: 5, fps: 12, width: 480 };
    case 'compress-video': return { format: 'mp4', target: null, height: 0, quality: 'balanced', mute: false };
    case 'convert-video': return { format: 'webm', target: null, height: 0, quality: 'high', mute: false };
    default: return {};
  }
}

function Seg({ value, onChange, options }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => (
        <button key={String(v)} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

const Field = ({ label, children, hint }) => (
  <div className="field">
    <div className="field-label">{label}{hint && <span className="muted"> · {hint}</span>}</div>
    {children}
  </div>
);

function Estimate({ est, inSize, count }) {
  if (!est) return null;
  const size = est.size;
  const diff = size != null ? size - inSize : 0;
  return (
    <div className={`estimate ${est.loading ? 'loading' : ''}`}>
      <div><span className="muted">Original</span><b>{fmtBytes(inSize)}</b></div>
      <div className="arrow">→</div>
      <div><span className="muted">{est.loading ? 'Calculating…' : 'Output will be'}</span><b>{size != null ? fmtBytes(size) : '…'}</b></div>
      {size != null && (
        <div className={`delta ${diff <= 0 ? 'down' : 'up'}`}>{diff <= 0 ? '−' : '+'}{Math.abs(Math.round((diff / inSize) * 100))}%</div>
      )}
      {size != null && !est.err && (
        <div className="muted small full">
          {diff <= 0 ? `Saves ${fmtBytes(-diff)}` : `Adds ${fmtBytes(diff)}`}{est.dims ? ` · ${est.dims}` : ''}{count > 1 ? ' · shown for the first file' : ''}
        </div>
      )}
      {est.err && <div className="err small full">{est.err}</div>}
    </div>
  );
}

export default function ToolPage({ tool, onBack, user, onNeedAuth }) {
  const [files, setFiles] = useState([]);
  const [opt, setOpt] = useState(defaults(tool));
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [results, setResults] = useState([]);
  const [sel, setSel] = useState(0);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(false);
  const [vidMeta, setVidMeta] = useState(null);
  const [srcImg, setSrcImg] = useState(null); // decoded image for the form cropper
  const [beforeUrl, setBeforeUrl] = useState(null); // displayable original (HEIC converted)
  const [pdfPages, setPdfPages] = useState(null); // { pages, sources }
  const inputRef = useRef(null);
  const set = (k) => (v) => setOpt((o) => ({ ...o, [k]: v }));

  useEffect(() => { setFiles([]); setResults([]); setOpt(defaults(tool)); setError(''); setPdfPages(null); setSrcImg(null); }, [tool.id]);

  // Prepare previews whenever the file list changes.
  useEffect(() => {
    let live = true;
    setBeforeUrl(null);
    if (!files.length) { setPdfPages(null); setSrcImg(null); return; }
    const f = files[0];
    if (isHeic(f)) heicToBlob(f).then((b) => live && setBeforeUrl(url(b))).catch(() => live && setError('Could not read this HEIC file.'));
    if (tool.kind === 'form') decodeImage(f).then((img) => live && setSrcImg(img)).catch((e) => live && setError(e.message));
    if (tool.kind === 'pdf-organize') {
      setStatus('Reading pages…');
      import('../lib/pdforg.js').then(({ loadPages }) => loadPages(files)).then((r) => live && setPdfPages(r)).catch(() => live && setError('Could not read this PDF. It may be damaged or password-protected.'));
    }
    return () => { live = false; };
  }, [files, tool.kind]);

  const addFiles = (list) => {
    const arr = [...list].filter(Boolean);
    if (!arr.length) return;
    setResults([]); setError('');
    setFiles((f) => (tool.multi ? [...f, ...arr] : [arr[0]]));
    if (tool.accept.startsWith('video')) {
      import('../lib/video.js').then(({ videoMeta }) => videoMeta(arr[0]).then(setVidMeta).catch(() => setVidMeta(null)));
    }
  };

  useEffect(() => {
    const onPaste = (e) => { const fl = e.clipboardData?.files; if (fl?.length) addFiles(fl); };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const totalIn = files.reduce((s, f) => s + f.size, 0);
  const firstUrl = useMemo(() => (files[0] ? (isHeic(files[0]) ? beforeUrl : url(files[0])) : null), [files, beforeUrl]);

  const shrinkOnly = tool.id === 'compress-image' || (tool.id === 'resize-image' && opt.dir !== 'up');

  async function makeImage(f, onP = () => {}) {
    const format = opt.format === 'keep' ? fmtFromMime(f.type) : opt.format;
    let r = await processImage(f, { format, targetBytes: opt.target, scalePct: opt.scalePct, pad: opt.pad, sharpen: tool.id === 'upscale-image' ? opt.sharpen : 0 }, onP);
    // Compress must never make a file bigger.
    if (shrinkOnly && r.blob.size >= f.size) r = await processImage(f, { format, targetBytes: Math.round(f.size * 0.85), scalePct: opt.scalePct }, () => {});
    return { ...r, format };
  }

  async function makePdf(f, onP) {
    const { resizePdf, padPdf } = await import('../lib/pdf.js');
    let blob = await resizePdf(f, { targetBytes: opt.target }, onP);
    if (opt.dir !== 'up' && blob.size >= f.size) {
      blob = await resizePdf(f, { targetBytes: Math.round(f.size * 0.85) }, onP);
      if (blob.size >= f.size) throw new Error('This PDF is already as small as it can get without losing quality. Try a lower target like "Under 100 KB".');
    }
    if (opt.dir === 'up' && opt.target && blob.size < opt.target) blob = await padPdf(blob, opt.target);
    return blob;
  }

  // ---- Live estimate: re-run on the first file whenever options change ----
  const [est, setEst] = useState(null); // { loading, size, dims, err, key, data }
  const estKey = files[0] ? JSON.stringify([files[0].name, files[0].size, files[0].lastModified, opt]) : null;
  const canEstimate = (tool.kind === 'image' || tool.kind === 'pdf-resize') && files.length > 0;
  useEffect(() => {
    if (!canEstimate) { setEst(null); return; }
    let live = true;
    setEst((e) => ({ ...(e || {}), loading: true, err: null }));
    const t = setTimeout(async () => {
      try {
        if (tool.kind === 'image') {
          const r = await makeImage(files[0]);
          if (live) setEst({ loading: false, size: r.blob.size, dims: `${r.srcWidth}×${r.srcHeight} → ${r.width}×${r.height}`, key: estKey, data: r });
        } else {
          const b = await makePdf(files[0]);
          if (live) setEst({ loading: false, size: b.size, key: estKey, data: b });
        }
      } catch (e) { if (live) setEst({ loading: false, err: e.message }); }
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [estKey, canEstimate]);

  const estPreview = useMemo(() => (est?.data?.blob ? url(est.data.blob) : null), [est?.data]);

  async function run() {
    setBusy(true); setError(''); setResults([]); setProgress(0); setStatus('Working…');
    const prog = (p) => setProgress(p);
    const out = [];
    try {
      const k = tool.kind;
      if (k === 'image') {
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          setStatus(`Optimising ${f.name} (${i + 1}/${files.length})`);
          const r = i === 0 && est?.key === estKey && est.data ? est.data : await makeImage(f, (p) => prog((i + p) / files.length));
          const format = r.format;
          out.push({ name: `${baseName(f.name)}.${format}`, blob: r.blob, inSize: f.size, before: isHeic(f) ? url(await heicToBlob(f)) : url(f), after: url(r.blob), cmp: 'image', info: `${r.srcWidth}×${r.srcHeight} → ${r.width}×${r.height}` });
        }
      } else if (k === 'form') {
        setStatus('Fitting your photo to the size and KB range…');
        const canvas = renderCrop(srcImg, opt);
        const png = await new Promise((r) => canvas.toBlob(r, 'image/png'));
        const res = await processImage(new File([png], 'crop.png', { type: 'image/png' }), { format: 'jpg', fixed: true, targetBytes: opt.max * 1024, minBytes: opt.min * 1024 }, prog);
        out.push({ name: `${baseName(files[0].name)}-${opt.w}x${opt.h}.jpg`, blob: res.blob, inSize: files[0].size, before: firstUrl, after: url(res.blob), cmp: 'image', info: `${opt.w}×${opt.h}px · needs ${opt.min}–${opt.max} KB · ${res.blob.size >= opt.min * 1024 && res.blob.size <= opt.max * 1024 ? '✓ within range' : '⚠ outside range'}` });
      } else if (k === 'pdf-organize') {
        const { organizePdf } = await import('../lib/pdforg.js');
        if (!pdfPages?.pages.length) throw new Error('No pages left to save.');
        setStatus('Building PDF…');
        const parts = await organizePdf(pdfPages.sources, pdfPages.pages, opt.out, prog);
        const { firstPagePreview } = await import('../lib/pdf.js');
        for (const p of parts) out.push({ name: `${baseName(files[0].name)}${tool.id === 'merge-pdf' && files.length > 1 ? '-merged' : ''}${p.suffix}.pdf`, blob: p.blob, inSize: parts.length === 1 ? totalIn : undefined, preview: parts.length <= 30 ? await firstPagePreview(new File([p.blob], 'x.pdf'), 1) : null, icon: '📄' });
      } else if (k === 'pdf-resize') {
        const { firstPagePreview } = await import('../lib/pdf.js');
        setStatus('Re-rendering pages and searching for the best quality at your size…');
        const blob = est?.key === estKey && est.data ? est.data : await makePdf(files[0], prog);
        const name = `${baseName(files[0].name)}-${opt.target ? fmtBytes(opt.target).replace(' ', '') : 'compressed'}.pdf`;
        out.push({ name, blob, inSize: files[0].size, before: await firstPagePreview(files[0]), after: await firstPagePreview(new File([blob], 'x.pdf')), cmp: 'image', info: 'Page 1 preview' });
      } else if (k === 'pdf-to-img') {
        const { pdfToImages } = await import('../lib/pdf.js');
        setStatus('Rendering pages…');
        const pages = await pdfToImages(files[0], opt, prog);
        pages.forEach((p) => out.push({ name: `${baseName(files[0].name)}-${p.name}`, blob: p.blob, preview: url(p.blob) }));
      } else if (k === 'img-to-pdf') {
        const { imagesToPdf, firstPagePreview } = await import('../lib/pdf.js');
        setStatus('Building your PDF…');
        const blob = await imagesToPdf(files, opt, prog);
        out.push({ name: `${baseName(files[0].name)}.pdf`, blob, inSize: totalIn, preview: await firstPagePreview(new File([blob], 'x.pdf')) });
      } else if (k === 'pdf-to-word') {
        const { pdfToWord } = await import('../lib/word.js');
        setStatus(opt.mode === 'text' ? 'Extracting text and paragraphs…' : 'Placing each page into Word…');
        const blob = await pdfToWord(files[0], opt, prog);
        out.push({ name: `${baseName(files[0].name)}.docx`, blob, inSize: files[0].size, icon: '📝' });
      } else if (k === 'word-to-pdf') {
        const { wordToPdf } = await import('../lib/word.js');
        const { firstPagePreview } = await import('../lib/pdf.js');
        setStatus('Laying out your document…');
        const blob = await wordToPdf(files[0], prog);
        out.push({ name: `${baseName(files[0].name)}.pdf`, blob, inSize: files[0].size, preview: await firstPagePreview(new File([blob], 'x.pdf')) });
      } else if (k === 'img-to-gif') {
        const { imagesToGif } = await import('../lib/gif.js');
        setStatus('Encoding GIF frames…');
        const blob = await imagesToGif(files, opt, prog);
        out.push({ name: `${baseName(files[0].name)}.gif`, blob, inSize: totalIn, before: url(files[0]), after: url(blob), cmp: 'image' });
      } else if (k === 'gif-to-img') {
        const { gifToImages } = await import('../lib/gif.js');
        setStatus('Decoding frames…');
        const r = await gifToImages(files[0], opt, prog);
        r.files.forEach((p, i) => out.push({ name: `${baseName(files[0].name)}-${p.name}`, blob: p.blob, inSize: i === 0 ? files[0].size : undefined, before: url(files[0]), after: url(p.blob), cmp: 'image', info: `${r.total} frames in GIF` }));
      } else if (k === 'video-to-gif') {
        const { videoToGif } = await import('../lib/video.js');
        setStatus('Loading video engine (first time takes a few seconds)…');
        const blob = await videoToGif(files[0], opt, (p) => { setStatus('Making GIF…'); prog(p); });
        out.push({ name: `${baseName(files[0].name)}.gif`, blob, inSize: files[0].size, preview: url(blob) });
      } else if (k === 'video') {
        const { processVideo } = await import('../lib/video.js');
        setStatus('Loading video engine (first time takes a few seconds)…');
        let blob = await processVideo(files[0], { ...opt, targetBytes: opt.target, height: opt.height || undefined },
          (p) => { setStatus('Encoding video…'); prog(p); });
        if (tool.id === 'compress-video' && blob.size >= files[0].size) {
          setStatus('Making it smaller…');
          blob = await processVideo(files[0], { ...opt, targetBytes: Math.round(files[0].size * 0.8), height: opt.height || undefined }, prog);
        }
        const playable = ['mp4', 'webm', 'mov'].includes(opt.format);
        out.push({ name: `${baseName(files[0].name)}.${opt.format}`, blob, inSize: files[0].size, before: playable ? url(files[0]) : null, after: playable ? url(blob) : null, cmp: playable ? 'video' : null, icon: opt.format === 'mp3' ? '🎵' : '🎥' });
      }
      setResults(out); setSel(0); setProgress(1); setStatus('');
      if (user) {
        const h = JSON.parse(localStorage.getItem('cv_history_' + user.email) || '[]');
        h.unshift({ tool: tool.title, files: out.map((o) => o.name), at: Date.now() });
        localStorage.setItem('cv_history_' + user.email, JSON.stringify(h.slice(0, 50)));
      }
    } catch (e) {
      console.error(e);
      setError(e.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  async function downloadAll() {
    if (results.length === 1) return download(results[0].blob, results[0].name);
    const zip = new JSZip();
    results.forEach((r) => zip.file(r.name, r.blob));
    download(await zip.generateAsync({ type: 'blob' }), `${tool.id}-${Date.now()}.zip`);
  }

  const r = results[sel];
  const isImg = tool.kind === 'image';
  const isVid = tool.kind === 'video';
  const showTarget = (isImg && !['convert-image', 'upscale-image', 'heic-to-jpg'].includes(tool.id)) || tool.kind === 'pdf-resize' || tool.id === 'compress-video';
  const dirs = ['resize-image', 'resize-pdf'].includes(tool.id) ? ['down', 'up'] : ['down'];

  return (
    <section className="tool-page">
      <button className="back" onClick={onBack}>← All tools</button>
      <div className="tool-head">
        <span className="tool-icon big">{tool.icon}</span>
        <div>
          <h1>{tool.title}</h1>
          <p className="muted">{tool.desc}</p>
        </div>
      </div>

      <div className="workspace">
        <div className="card pane">
          <div
            className={`drop ${drag ? 'drag' : ''} ${files.length ? 'has' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
            onClick={() => inputRef.current.click()}
          >
            <input ref={inputRef} type="file" hidden accept={tool.accept} multiple={!!tool.multi} onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
            {!files.length ? (
              <>
                <div className="drop-icon">⬆</div>
                <div className="drop-title">Drop {tool.multi ? 'files' : 'a file'} here or <u>browse</u></div>
                <div className="muted small">You can also paste with Ctrl/⌘ + V. Files are processed on your device and never uploaded.</div>
              </>
            ) : (
              <div className="file-list" onClick={(e) => e.stopPropagation()}>
                {files.map((f, i) => (
                  <div className="file-row" key={i}>
                    <span className="fname">{f.name}</span>
                    <span className="muted">{fmtBytes(f.size)}</span>
                    <button className="x sm" onClick={() => { setFiles(files.filter((_, j) => j !== i)); setResults([]); }}>×</button>
                  </div>
                ))}
                <button className="btn ghost sm" onClick={() => inputRef.current.click()}>{tool.multi ? '+ Add more' : 'Replace file'}</button>
              </div>
            )}
          </div>

          {files.length > 0 && (
            <div className="options">
              {isImg && (
                <Field label="Output format">
                  <Seg value={opt.format} onChange={set('format')} options={[...(tool.id === 'convert-image' ? [] : [['keep', 'Same as input']]), ...Object.entries(IMAGE_FORMATS).map(([k, v]) => [k, v.label])]} />
                </Field>
              )}
              {showTarget && (
                <SizeTarget inputSize={files[0].size} kind={isVid ? 'video' : 'image'} value={opt.target} onChange={set('target')}
                  dirs={dirs} dir={opt.dir || 'down'} onDir={(d) => setOpt((o) => ({ ...o, dir: d, target: d === 'up' ? (sizeUpDefault(files[0].size)) : null }))} />
              )}
              {isImg && opt.target && opt.target > files[0].size && (opt.format === 'jpg' || (opt.format === 'keep' && files[0].type === 'image/jpeg')) && (
                <label className="check"><input type="checkbox" checked={opt.pad} onChange={(e) => set('pad')(e.target.checked)} /> Hit the exact size (useful for form uploads that need a minimum KB)</label>
              )}
              {tool.id === 'upscale-image' && <>
                <Field label="Enlarge by">
                  <Seg value={opt.scalePct} onChange={set('scalePct')} options={[[150, '1.5×'], [200, '2×'], [300, '3×'], [400, '4×']]} />
                </Field>
                <Field label="Sharpness">
                  <Seg value={opt.sharpen} onChange={set('sharpen')} options={[[0, 'Off'], [0.35, 'Soft'], [0.5, 'Normal'], [0.9, 'Strong']]} />
                </Field>
              </>}
              {isImg && ['compress-image', 'convert-image', 'heic-to-jpg'].includes(tool.id) && (
                <Field label="Dimensions" hint={opt.target ? 'may be reduced to reach the size' : 'optional: make width and height smaller'}>
                  <Seg value={opt.scalePct} onChange={set('scalePct')} options={[[25, '25%'], [50, '50%'], [75, '75%'], [100, 'Original']]} />
                </Field>
              )}
              {tool.kind === 'form' && <>
                <Field label="Preset">
                  <div className="preset-grid">
                    {FORM_PRESETS.map((p) => (
                      <button key={p.id} className={`preset ${opt.preset === p.id ? 'on' : ''}`}
                        onClick={() => setOpt((o) => ({ ...o, preset: p.id, w: p.w, h: p.h, min: p.min, max: p.max, whiten: p.kind === 'sign', zoom: 1, ox: 0, oy: 0 }))}>
                        <b>{p.label}</b><span>{p.id === 'custom' ? 'Set your own' : `${p.w}×${p.h}px · ${p.min}–${p.max} KB`}</span>
                      </button>
                    ))}
                  </div>
                </Field>
                <div className="row2">
                  <label>Width (px)<input type="number" min="20" value={opt.w} onChange={(e) => setOpt((o) => ({ ...o, preset: 'custom', w: Math.max(20, +e.target.value || 20) }))} /></label>
                  <label>Height (px)<input type="number" min="20" value={opt.h} onChange={(e) => setOpt((o) => ({ ...o, preset: 'custom', h: Math.max(20, +e.target.value || 20) }))} /></label>
                  <label>Min size (KB)<input type="number" min="0" value={opt.min} onChange={(e) => setOpt((o) => ({ ...o, preset: 'custom', min: Math.max(0, +e.target.value || 0) }))} /></label>
                  <label>Max size (KB)<input type="number" min="1" value={opt.max} onChange={(e) => setOpt((o) => ({ ...o, preset: 'custom', max: Math.max(1, +e.target.value || 1) }))} /></label>
                </div>
                <label className="check"><input type="checkbox" checked={opt.whiten} onChange={(e) => set('whiten')(e.target.checked)} /> Clean white background (best for signatures on paper)</label>
                <div className="note">Always check the exact size rule on the form you're filling. 1 cm at 300 DPI ≈ 118 px.</div>
              </>}
              {tool.kind === 'pdf-organize' && (
                <Field label="Save as">
                  <Seg value={opt.out} onChange={set('out')} options={[['one', 'One PDF'], ['each', 'One PDF per page (ZIP)']]} />
                </Field>
              )}
              {tool.kind === 'pdf-to-img' && <>
                <Field label="Format"><Seg value={opt.format} onChange={set('format')} options={[['jpg', 'JPG'], ['png', 'PNG']]} /></Field>
                <Field label="Quality (DPI)"><Seg value={opt.dpi} onChange={set('dpi')} options={[[72, '72 · small'], [150, '150 · standard'], [300, '300 · print']]} /></Field>
              </>}
              {tool.kind === 'img-to-pdf' && (
                <Field label="Page size"><Seg value={opt.pageSize} onChange={set('pageSize')} options={[['fit', 'Fit to image'], ['a4', 'A4']]} /></Field>
              )}
              {tool.kind === 'pdf-to-word' && (
                <Field label="Conversion mode">
                  <Seg value={opt.mode} onChange={set('mode')} options={[['text', 'Editable text'], ['exact', 'Exact look (pages as images)']]} />
                </Field>
              )}
              {tool.kind === 'img-to-gif' && <>
                <Field label="Width"><Seg value={opt.width} onChange={set('width')} options={[[320, '320px'], [480, '480px'], [600, '600px'], [800, '800px']]} /></Field>
                <Field label="Frame delay"><Seg value={opt.delay} onChange={set('delay')} options={[[100, '0.1s'], [250, '0.25s'], [500, '0.5s'], [1000, '1s'], [2000, '2s']]} /></Field>
              </>}
              {tool.kind === 'gif-to-img' && <>
                <Field label="Format"><Seg value={opt.format} onChange={set('format')} options={[['png', 'PNG'], ['jpg', 'JPG'], ['webp', 'WEBP']]} /></Field>
                <Field label="Frames"><Seg value={opt.which} onChange={set('which')} options={[['first', 'First frame'], ['all', 'All frames (ZIP)']]} /></Field>
              </>}
              {tool.kind === 'video-to-gif' && <>
                <Field label="Start at (seconds)" hint={vidMeta ? `video is ${vidMeta.duration.toFixed(1)}s` : ''}>
                  <input type="range" min="0" max={Math.max(0, (vidMeta?.duration || 10) - 0.5)} step="0.1" value={opt.start} onChange={(e) => set('start')(+e.target.value)} />
                  <span className="val">{opt.start.toFixed(1)}s</span>
                </Field>
                <Field label="Length"><Seg value={opt.duration} onChange={set('duration')} options={[[2, '2s'], [3, '3s'], [5, '5s'], [8, '8s'], [10, '10s']]} /></Field>
                <Field label="Smoothness"><Seg value={opt.fps} onChange={set('fps')} options={[[8, '8 fps'], [12, '12 fps'], [15, '15 fps'], [24, '24 fps']]} /></Field>
                <Field label="Width"><Seg value={opt.width} onChange={set('width')} options={[[320, '320px'], [480, '480px'], [640, '640px'], [800, '800px']]} /></Field>
              </>}
              {isVid && <>
                <Field label="Output format">
                  <select value={opt.format} onChange={(e) => set('format')(e.target.value)}>
                    {Object.entries(VIDEO_OUT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                {opt.format !== 'mp3' && <>
                  <Field label="Resolution" hint={vidMeta ? `source ${vidMeta.width}×${vidMeta.height}` : ''}>
                    <Seg value={opt.height} onChange={set('height')} options={[[0, 'Original'], [1080, '1080p'], [720, '720p'], [480, '480p'], [360, '360p']]} />
                  </Field>
                  {!opt.target && <Field label="Quality"><Seg value={opt.quality} onChange={set('quality')} options={[['high', 'High'], ['balanced', 'Balanced'], ['small', 'Smallest']]} /></Field>}
                  <label className="check"><input type="checkbox" checked={opt.mute} onChange={(e) => set('mute')(e.target.checked)} /> Remove audio</label>
                </>}
              </>}

              {canEstimate && <Estimate est={est} inSize={files[0].size} count={files.length} />}
              {tool.id === 'compress-video' && files[0] && (
                <div className="estimate">
                  <div><span className="muted">Original</span><b>{fmtBytes(files[0].size)}</b></div>
                  <div className="arrow">→</div>
                  <div><span className="muted">Expected</span><b>{opt.target ? `≈ ${fmtBytes(opt.target)}` : '30–60% smaller'}</b></div>
                  {opt.target && <div className="delta down">−{Math.round((1 - opt.target / files[0].size) * 100)}%</div>}
                  {!opt.target && <div className="muted small full">Pick a size above for an exact result.</div>}
                </div>
              )}
              <button className="btn primary wide go" disabled={busy || !files.length || (tool.kind === 'form' && !srcImg) || (tool.kind === 'pdf-organize' && !pdfPages)} onClick={run}>
                {busy ? 'Working…' : dirs.length > 1 ? (opt.dir === 'up' ? '↑ Increase size →' : '↓ Decrease size →') : `${tool.title} →`}
              </button>
              {busy && (
                <div className="progress">
                  <div className="bar"><div style={{ width: `${Math.round(progress * 100)}%` }} /></div>
                  <div className="muted small">{status} {Math.round(progress * 100)}%</div>
                </div>
              )}
              {error && <div className="err">{error}</div>}
            </div>
          )}
        </div>

        <div className="card pane result">
          {tool.kind === 'form' && srcImg && !results.length && <FormCrop img={srcImg} opt={opt} setOpt={setOpt} />}
          {tool.kind === 'pdf-organize' && files.length > 0 && !results.length && (
            pdfPages ? <PageGrid pages={pdfPages.pages} setPages={(fn) => setPdfPages((d) => ({ ...d, pages: typeof fn === 'function' ? fn(d.pages) : fn }))} />
              : <div className="empty"><div className="empty-art">⏳</div><div>Reading pages…</div></div>
          )}
          {!results.length && !(tool.kind === 'form' && srcImg) && !(tool.kind === 'pdf-organize' && files.length) && (
            tool.kind === 'image' && firstUrl && estPreview ? (
              <>
                <CompareSlider before={firstUrl} after={estPreview} beforeLabel={`Before · ${fmtBytes(files[0].size)}`} afterLabel={`Preview · ${fmtBytes(est.size)}`} />
                <div className="muted small center">Live preview of the result. Press the button below the options to finish and download.</div>
              </>
            ) : files.length && firstUrl && (tool.accept.startsWith('image') || tool.accept.startsWith('video')) ? (
              <div className="preview-only">
                {tool.accept.startsWith('video') ? <video src={firstUrl} controls muted playsInline /> : <img src={firstUrl} alt="" />}
                <div className="muted small center">Original preview. Pick your options and run.</div>
              </div>
            ) : (
              <div className="empty">
                <div className="empty-art">✦</div>
                <div>Your result will appear here with a <b>before / after</b> slider.</div>
              </div>
            )
          )}
          {r && (tool.kind === 'form' || tool.kind === 'pdf-organize') && (
            <button className="btn link back-edit" onClick={() => setResults([])}>← Back to editing</button>
          )}
          {r && <>
            {r.cmp ? (
              <CompareSlider before={r.before} after={r.after} type={r.cmp} beforeLabel={`Before · ${fmtBytes(r.inSize ?? files[0]?.size)}`} afterLabel={`After · ${fmtBytes(r.blob.size)}`} />
            ) : r.preview ? (
              <div className="preview-only"><img src={r.preview} alt="" /></div>
            ) : (
              <div className="empty"><div className="empty-art">{r.icon || '📁'}</div><div>{r.name}</div></div>
            )}
            {r.inSize != null && (
              <div className="stats">
                <div><span className="muted">Original</span><b>{fmtBytes(r.inSize)}</b></div>
                <div className="arrow">→</div>
                <div><span className="muted">Result</span><b>{fmtBytes(r.blob.size)}</b></div>
                <div className={`delta ${r.blob.size <= r.inSize ? 'down' : 'up'}`}>
                  {r.blob.size <= r.inSize ? '−' : '+'}{Math.abs(Math.round((1 - r.blob.size / r.inSize) * 100))}%
                </div>
                {r.info && <div className="muted small info">{r.info}</div>}
              </div>
            )}
            {results.length > 1 && (
              <div className="thumbs">
                {results.map((x, i) => (
                  <button key={i} className={`thumb ${i === sel ? 'on' : ''}`} onClick={() => setSel(i)} title={x.name}>
                    {(x.after || x.preview) ? <img src={x.preview || x.after} alt="" /> : <span>{i + 1}</span>}
                    <small>{fmtBytes(x.blob.size)}</small>
                  </button>
                ))}
              </div>
            )}
            <div className="dl-row">
              <button className="btn primary" onClick={() => download(r.blob, r.name)}>⬇ Download {r.name.split('.').pop().toUpperCase()}</button>
              {results.length > 1 && <button className="btn ghost" onClick={downloadAll}>Download all ({results.length}) as ZIP</button>}
              {!user && <button className="btn link" onClick={onNeedAuth}>Sign up to keep a history</button>}
            </div>
          </>}
        </div>
      </div>
    </section>
  );
}
