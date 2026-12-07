import React, { useEffect, useRef } from 'react';
import { renderCrop } from '../lib/forms.js';

// Live crop preview: drag to move, slider to zoom.
export default function FormCrop({ img, opt, setOpt }) {
  const holder = useRef(null);
  const drag = useRef(null);

  useEffect(() => {
    if (!img || !holder.current) return;
    const c = renderCrop(img, { w: opt.w, h: opt.h, zoom: opt.zoom, ox: opt.ox, oy: opt.oy, whiten: opt.whiten });
    c.className = 'crop-canvas';
    holder.current.replaceChildren(c);
  }, [img, opt.w, opt.h, opt.zoom, opt.ox, opt.oy, opt.whiten]);

  const onDown = (e) => {
    const pt = e.touches ? e.touches[0] : e;
    drag.current = { x: pt.clientX, y: pt.clientY, ox: opt.ox, oy: opt.oy };
  };
  useEffect(() => {
    const move = (e) => {
      if (!drag.current || !holder.current) return;
      const pt = e.touches ? e.touches[0] : e;
      const r = holder.current.getBoundingClientRect();
      const clamp = (v) => Math.max(-1, Math.min(1, v));
      setOpt((o) => ({ ...o, ox: clamp(drag.current.ox - ((pt.clientX - drag.current.x) / r.width) * 2), oy: clamp(drag.current.oy - ((pt.clientY - drag.current.y) / r.height) * 2) }));
    };
    const up = () => (drag.current = null);
    window.addEventListener('mousemove', move); window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('mouseup', up); window.addEventListener('touchend', up);
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('touchmove', move); window.removeEventListener('mouseup', up); window.removeEventListener('touchend', up); };
  }, [setOpt]);

  return (
    <div className="crop">
      <div className="crop-stage">
        <div ref={holder} className="crop-holder" style={{ aspectRatio: `${opt.w} / ${opt.h}` }} onMouseDown={onDown} onTouchStart={onDown} />
      </div>
      <div className="cmp-tools">
        <span className="muted small">Drag the photo to position it · output {opt.w}×{opt.h}px</span>
        <label className="zoom">Zoom
          <input type="range" min="1" max="3" step="0.02" value={opt.zoom} onChange={(e) => setOpt((o) => ({ ...o, zoom: +e.target.value }))} />
        </label>
        <button className="btn ghost sm" onClick={() => setOpt((o) => ({ ...o, zoom: 1, ox: 0, oy: 0 }))}>Reset</button>
      </div>
    </div>
  );
}
