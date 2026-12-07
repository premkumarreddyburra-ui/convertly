import React, { useEffect, useState } from 'react';
import { sizePresets, KB, MB, fmtBytes } from '../lib/util.js';

/**
 * Target size picker.
 * dirs: ['down'] for compress tools (reduce only), ['down','up'] for resize tools (switch shown).
 * value: null (automatic) or bytes. dir / onDir: current direction.
 */
export default function SizeTarget({ inputSize, kind = 'image', value, onChange, dirs = ['down'], dir = 'down', onDir }) {
  const { down, up } = sizePresets(inputSize, kind);
  const [custom, setCustom] = useState('');
  const [unit, setUnit] = useState(kind === 'video' ? 'MB' : 'KB');
  const list = dir === 'up' ? up : down;
  const customBytes = parseFloat(custom) > 0 ? Math.round(parseFloat(custom) * (unit === 'MB' ? MB : KB)) : null;
  const wrongWay = customBytes && (dir === 'down' ? customBytes >= inputSize : customBytes <= inputSize);

  useEffect(() => { setCustom(''); }, [dir]);

  const applyCustom = (v, u = unit) => {
    setCustom(v);
    const n = parseFloat(v);
    if (n > 0) onChange(Math.round(n * (u === 'MB' ? MB : KB)));
  };

  return (
    <div className="size-target">
      {dirs.length > 1 && (
        <div className="dir-switch">
          <button className={dir === 'down' ? 'on down' : ''} onClick={() => onDir('down')}>↓ Decrease size</button>
          <button className={dir === 'up' ? 'on up' : ''} onClick={() => onDir('up')}>↑ Increase size</button>
        </div>
      )}
      <div className="field-label">
        {dir === 'up' ? 'Make it bigger' : 'Make it smaller'} <span className="muted">· your file is {fmtBytes(inputSize)}</span>
      </div>
      <div className="chips">
        {dir === 'down' && (
          <button className={`chip ${value == null ? 'on' : ''}`} onClick={() => onChange(null)}>✨ Auto (smaller, best quality)</button>
        )}
        {list.map((p) => (
          <button key={p.bytes} className={`chip ${dir === 'up' ? 'up' : ''} ${value === p.bytes ? 'on' : ''}`} onClick={() => { setCustom(''); onChange(p.bytes); }}>
            {p.label}{p.hint && <em> {p.hint}</em>}
            <em className="pct"> {dir === 'up' ? '+' : '−'}{Math.abs(Math.round((1 - p.bytes / inputSize) * 100))}%</em>
          </button>
        ))}
        {!list.length && <span className="muted small">{dir === 'down' ? 'This file is already very small. Enter a custom size below.' : 'Enter a custom size below.'}</span>}
      </div>
      <div className="sub-label">Custom {dir === 'up' ? 'size (bigger than your file)' : 'size (smaller than your file)'}</div>
      <div className={`custom ${customBytes && value === customBytes ? 'on' : ''}`}>
        <input type="number" min="1" placeholder={kind === 'video' ? 'e.g. 12' : dir === 'up' ? 'e.g. 500' : 'e.g. 75'} value={custom} onChange={(e) => applyCustom(e.target.value)} />
        <select value={unit} onChange={(e) => { setUnit(e.target.value); applyCustom(custom, e.target.value); }}>
          <option>KB</option><option>MB</option>
        </select>
      </div>
      {wrongWay && <div className="err small">{dir === 'down' ? `That's not smaller than ${fmtBytes(inputSize)}. ${dirs.length > 1 ? 'Switch to Increase size to make it bigger.' : 'Use "Increase / reduce size" to make it bigger.'}` : `That's not bigger than ${fmtBytes(inputSize)}.`}</div>}
    </div>
  );
}
