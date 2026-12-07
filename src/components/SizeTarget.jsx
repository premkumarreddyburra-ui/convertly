import React, { useState } from 'react';
import { sizePresets, KB, MB, fmtBytes } from '../lib/util.js';

// value: null (best quality) or bytes
export default function SizeTarget({ inputSize, kind = 'image', value, onChange }) {
  const { down, up } = sizePresets(inputSize, kind);
  const [custom, setCustom] = useState('');
  const [unit, setUnit] = useState(kind === 'video' ? 'MB' : 'KB');
  const isPreset = value == null || [...down, ...up].some((p) => p.bytes === value);

  const applyCustom = (v, u = unit) => {
    setCustom(v);
    const n = parseFloat(v);
    if (n > 0) onChange(Math.round(n * (u === 'MB' ? MB : KB)));
  };

  return (
    <div className="size-target">
      <div className="field-label">Target size <span className="muted">· your file is {fmtBytes(inputSize)}</span></div>
      <div className="chips">
        <button className={`chip ${value == null ? 'on' : ''}`} onClick={() => onChange(null)}>✨ Best quality</button>
      </div>
      {down.length > 0 && <>
        <div className="sub-label">↓ Reduce size</div>
        <div className="chips">
          {down.map((p) => (
            <button key={p.bytes} className={`chip ${value === p.bytes ? 'on' : ''}`} onClick={() => onChange(p.bytes)}>
              {p.label}{p.hint && <em> {p.hint}</em>}
            </button>
          ))}
        </div>
      </>}
      {up.length > 0 && <>
        <div className="sub-label">↑ Increase size</div>
        <div className="chips">
          {up.map((p) => (
            <button key={p.bytes} className={`chip up ${value === p.bytes ? 'on' : ''}`} onClick={() => onChange(p.bytes)}>{p.label}</button>
          ))}
        </div>
      </>}
      <div className="sub-label">Custom size</div>
      <div className={`custom ${!isPreset ? 'on' : ''}`}>
        <input type="number" min="1" placeholder={kind === 'video' ? 'e.g. 12' : 'e.g. 75'} value={custom} onChange={(e) => applyCustom(e.target.value)} />
        <select value={unit} onChange={(e) => { setUnit(e.target.value); applyCustom(custom, e.target.value); }}>
          <option>KB</option><option>MB</option>
        </select>
      </div>
    </div>
  );
}
