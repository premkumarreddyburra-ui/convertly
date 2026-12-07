import React, { useEffect, useRef, useState } from 'react';

// Drag the handle to reveal before (left) vs after (right). Works for images and videos.
// The box takes the image's own shape (no empty bands) and is capped at maxH; use Zoom for detail.
export default function CompareSlider({ before, after, type = 'image', beforeLabel = 'Before', afterLabel = 'After', maxH = 460 }) {
  const [ratio, setRatio] = useState(4 / 3);
  const [pos, setPos] = useState(50);
  const [zoom, setZoom] = useState(1);
  const box = useRef(null);
  const vb = useRef(null);
  const va = useRef(null);
  const dragging = useRef(false);

  const move = (clientX) => {
    const r = box.current.getBoundingClientRect();
    setPos(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  };

  useEffect(() => {
    const up = () => (dragging.current = false);
    const mm = (e) => dragging.current && move(e.touches ? e.touches[0].clientX : e.clientX);
    window.addEventListener('mouseup', up); window.addEventListener('touchend', up);
    window.addEventListener('mousemove', mm); window.addEventListener('touchmove', mm, { passive: true });
    return () => {
      window.removeEventListener('mouseup', up); window.removeEventListener('touchend', up);
      window.removeEventListener('mousemove', mm); window.removeEventListener('touchmove', mm);
    };
  }, []);

  // keep the two videos in sync
  useEffect(() => {
    if (type !== 'video') return;
    const a = va.current, b = vb.current;
    if (!a || !b) return;
    const sync = () => { if (Math.abs(a.currentTime - b.currentTime) > 0.15) a.currentTime = b.currentTime; };
    const play = () => a.play().catch(() => {});
    const pause = () => a.pause();
    b.addEventListener('timeupdate', sync); b.addEventListener('play', play); b.addEventListener('pause', pause); b.addEventListener('seeked', sync);
    return () => { b.removeEventListener('timeupdate', sync); b.removeEventListener('play', play); b.removeEventListener('pause', pause); b.removeEventListener('seeked', sync); };
  }, [type, before, after]);

  const media = type === 'video'
    ? (p) => <video ref={p.vref} src={p.src} muted={p.muted} playsInline loop controls={p.controls} className="cmp-media" style={{ transform: `scale(${zoom})` }}
        onLoadedMetadata={p.measure ? (e) => e.target.videoWidth && setRatio(e.target.videoWidth / e.target.videoHeight) : undefined} />
    : (p) => <img src={p.src} alt="" className="cmp-media" draggable={false} style={{ transform: `scale(${zoom})` }}
        onLoad={p.measure ? (e) => e.target.naturalWidth && setRatio(e.target.naturalWidth / e.target.naturalHeight) : undefined} />;

  return (
    <div className="compare-wrap">
      <div
        className="compare"
        ref={box}
        style={{ aspectRatio: String(ratio), width: `min(100%, ${Math.round(maxH * ratio)}px)` }}
        onMouseDown={(e) => { dragging.current = true; move(e.clientX); }}
        onTouchStart={(e) => { dragging.current = true; move(e.touches[0].clientX); }}
      >
        {media({ src: before, vref: vb, muted: true, controls: false, measure: true })}
        <div className="cmp-after" style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
          {media({ src: after, vref: va, muted: true })}
        </div>
        <div className="cmp-line" style={{ left: `${pos}%` }}>
          <div className="cmp-handle" role="slider" aria-valuenow={Math.round(pos)} tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 2)); if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + 2)); }}>
            <svg width="22" height="22" viewBox="0 0 24 24"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
        </div>
        <span className="cmp-tag left">{beforeLabel}</span>
        <span className="cmp-tag right">{afterLabel}</span>
      </div>
      <div className="cmp-tools">
        {type === 'video' && (
          <button className="btn ghost sm" onClick={() => { const b = vb.current; b.paused ? b.play() : b.pause(); }}>Play / Pause</button>
        )}
        <label className="zoom">Zoom
          <input type="range" min="1" max="4" step="0.1" value={zoom} onChange={(e) => setZoom(+e.target.value)} />
          <span>{zoom.toFixed(1)}×</span>
        </label>
      </div>
    </div>
  );
}
