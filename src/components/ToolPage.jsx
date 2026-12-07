import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import CompareSlider from './CompareSlider.jsx';
import SizeTarget from './SizeTarget.jsx';
import { fmtBytes, baseName, download } from '../lib/util.js';
import { processImage, IMAGE_FORMATS } from '../lib/image.js';

const VIDEO_OUT = { mp4: 'MP4 (H.264)', webm: 'WEBM (VP8)', mov: 'MOV', mkv: 'MKV', avi: 'AVI', mp3: 'MP3 (audio only)' };
const url = (b) => URL.createObjectURL(b);
const fmtFromMime = (m) => (m === 'image/png' ? 'png' : m === 'image/webp' ? 'webp' : 'jpg');

function defaults(tool) {
  switch (tool.id) {
    case 'compress-image': return { format: 'keep', target: null, scalePct: 100, pad: true };
    case 'resize-image': return { format: 'keep', target: null, scalePct: 100, pad: true };
    case 'convert-image': return { format: 'png', target: null, scalePct: 100, pad: true };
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
  const inputRef = useRef(null);
  const set = (k) => (v) => setOpt((o) => ({ ...o, [k]: v }));

  useEffect(() => { setFiles([]); setResults([]); setOpt(defaults(tool)); setError(''); }, [tool.id]);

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
  const firstUrl = useMemo(() => (files[0] ? url(files[0]) : null), [files]);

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
          const format = opt.format === 'keep' ? fmtFromMime(f.type) : opt.format;
          const r = await processImage(f, { format, targetBytes: opt.target, scalePct: opt.scalePct, pad: opt.pad },
            (p) => prog((i + p) / files.length));
          out.push({ name: `${baseName(f.name)}.${format}`, blob: r.blob, inSize: f.size, before: url(f), after: url(r.blob), cmp: 'image', info: `${r.srcWidth}×${r.srcHeight} → ${r.width}×${r.height}` });
        }
      } else if (k === 'pdf-resize') {
        const { resizePdf, firstPagePreview } = await import('../lib/pdf.js');
        setStatus('Re-rendering pages and searching for the best quality at your size…');
        const blob = await resizePdf(files[0], { targetBytes: opt.target }, prog);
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
        const blob = await processVideo(files[0], { ...opt, targetBytes: opt.target, height: opt.height || undefined },
          (p) => { setStatus('Encoding video…'); prog(p); });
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
  const showTarget = (isImg && tool.id !== 'convert-image') || tool.kind === 'pdf-resize' || isVid;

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
                <SizeTarget inputSize={files[0].size} kind={isVid ? 'video' : 'image'} value={opt.target} onChange={set('target')} />
              )}
              {isImg && opt.target && opt.target > files[0].size && (opt.format === 'jpg' || (opt.format === 'keep' && files[0].type === 'image/jpeg')) && (
                <label className="check"><input type="checkbox" checked={opt.pad} onChange={(e) => set('pad')(e.target.checked)} /> Hit the exact size (useful for form uploads that need a minimum KB)</label>
              )}
              {isImg && (
                <Field label="Dimensions" hint={opt.target ? 'size target may adjust this' : 'scale width and height'}>
                  <Seg value={opt.scalePct} onChange={set('scalePct')} options={[[25, '25%'], [50, '50%'], [75, '75%'], [100, 'Original'], [150, '150%'], [200, '2×'], [400, '4×']]} />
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

              <button className="btn primary wide go" disabled={busy || !files.length} onClick={run}>
                {busy ? 'Working…' : `${tool.title} →`}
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
          {!results.length && (
            files.length && firstUrl && (tool.accept.startsWith('image') || tool.accept.startsWith('video')) ? (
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
