import React from 'react';

// Thumbnails of PDF pages with rotate / move / delete.
export default function PageGrid({ pages, setPages }) {
  const upd = (i, fn) => setPages((ps) => ps.map((p, j) => (j === i ? fn(p) : p)));
  const move = (i, d) => setPages((ps) => {
    const j = i + d;
    if (j < 0 || j >= ps.length) return ps;
    const a = [...ps]; [a[i], a[j]] = [a[j], a[i]]; return a;
  });
  return (
    <div>
      <div className="grid-head">
        <b>{pages.length} page{pages.length === 1 ? '' : 's'}</b>
        <span className="muted small">Rotate, reorder or remove pages, then save.</span>
        <button className="btn ghost sm" onClick={() => setPages((ps) => ps.map((p) => ({ ...p, rot: (p.rot + 90) % 360 })))}>Rotate all ⟳</button>
      </div>
      <div className="pages">
        {pages.map((p, i) => (
          <div className="page-card" key={p.key}>
            <div className="page-thumb"><img src={p.thumb} alt="" style={{ transform: `rotate(${p.rot}deg)` }} /></div>
            <div className="page-no">{i + 1}<span className="muted"> · {p.label}</span></div>
            <div className="page-actions">
              <button title="Move left" onClick={() => move(i, -1)} disabled={i === 0}>←</button>
              <button title="Rotate" onClick={() => upd(i, (q) => ({ ...q, rot: (q.rot + 90) % 360 }))}>⟳</button>
              <button title="Delete" onClick={() => setPages((ps) => ps.filter((_, j) => j !== i))}>🗑</button>
              <button title="Move right" onClick={() => move(i, 1)} disabled={i === pages.length - 1}>→</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
