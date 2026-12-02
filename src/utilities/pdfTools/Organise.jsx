import React, { useEffect, useRef, useState } from 'react';
import { saveFile } from '../../utils/files';
import { moveItem, organisePdf } from './utils/pdf';
import { formatBytes } from './utils/pages';

const baseName = (name) => name.replace(/\.pdf$/i, '');

// Every page as a picture: drag to reorder, turn, duplicate or delete, then save.
export function OrganiseMode({ file, run, busy }) {
  const [thumbs, setThumbs] = useState({}); // source index → { url, aspect }
  const [plan, setPlan] = useState(() => Array.from({ length: file.pages }, (_, i) => ({ key: i, index: i, rotate: 0 })));
  const [dragFrom, setDragFrom] = useState(null);
  const [over, setOver] = useState(null);
  const nextKey = useRef(file.pages);
  const urls = useRef([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { renderThumbs } = await import('./utils/render');
      await renderThumbs(file.bytes, (i, url, aspect) => {
        urls.current.push(url);
        setThumbs((t) => ({ ...t, [i]: { url, aspect } }));
      }, () => cancelled).catch(() => {});
    })();
    return () => {
      cancelled = true;
      urls.current.forEach(URL.revokeObjectURL);
      urls.current = [];
    };
  }, [file]);

  const move = (from, to) => setPlan((p) => moveItem(p, from, to));
  const turn = (i, d) => setPlan((p) => p.map((x, k) => (k === i ? { ...x, rotate: (x.rotate + d + 360) % 360 } : x)));
  const del = (i) => setPlan((p) => p.filter((_, k) => k !== i));
  const dup = (i) => setPlan((p) => { const n = [...p]; n.splice(i + 1, 0, { ...p[i], key: nextKey.current++ }); return n; });
  const reset = () => setPlan(Array.from({ length: file.pages }, (_, i) => ({ key: i, index: i, rotate: 0 })));

  const changed = plan.length !== file.pages || plan.some((p, i) => p.index !== i || p.rotate);
  const save = () => run(async () => {
    const out = await organisePdf(file.bytes, plan);
    const saved = await saveFile(`${baseName(file.name)}-organised.pdf`, new Blob([out], { type: 'application/pdf' }));
    return saved.ok ? `Saved ${saved.name} (${plan.length} pages, ${formatBytes(out.length)})` : null;
  });

  return (
    <>
      <p className="tl-muted tl-gap">Drag pages to reorder. Use ◀ ▶ to move with the keyboard, ⟳ to turn, ⧉ to duplicate and ✕ to delete.</p>
      <div className="pdf-org" role="list">
        {plan.map((p, i) => {
          const t = thumbs[p.index];
          const sideways = p.rotate % 180 !== 0;
          return (
            <div
              key={p.key}
              role="listitem"
              className={`pdf-org-card ${over === i && dragFrom !== null ? 'over' : ''} ${dragFrom === i ? 'dragging' : ''}`}
              draggable
              onDragStart={(e) => { setDragFrom(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }}
              onDragOver={(e) => { e.preventDefault(); setOver(i); }}
              onDrop={(e) => { e.preventDefault(); if (dragFrom !== null) move(dragFrom, i); setDragFrom(null); setOver(null); }}
              onDragEnd={() => { setDragFrom(null); setOver(null); }}
            >
              <div className="pdf-org-thumb">
                {t ? <img src={t.url} alt={`Page ${p.index + 1}`} draggable={false} style={{ transform: `rotate(${p.rotate}deg)`, maxWidth: sideways ? '60%' : '100%', maxHeight: sideways ? '60%' : '100%' }} /> : <span className="tl-muted">…</span>}
              </div>
              <div className="pdf-org-label">{i + 1}{p.index + 1 !== i + 1 && <span className="tl-muted"> (was {p.index + 1})</span>}</div>
              <div className="pdf-org-btns">
                <button type="button" className="tl-btn secondary" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move page ${i + 1} earlier`}>◀</button>
                <button type="button" className="tl-btn secondary" onClick={() => turn(i, 90)} aria-label={`Turn page ${i + 1} right`}>⟳</button>
                <button type="button" className="tl-btn secondary" onClick={() => dup(i)} aria-label={`Duplicate page ${i + 1}`}>⧉</button>
                <button type="button" className="tl-btn secondary" disabled={plan.length === 1} onClick={() => del(i)} aria-label={`Delete page ${i + 1}`}>✕</button>
                <button type="button" className="tl-btn secondary" disabled={i === plan.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move page ${i + 1} later`}>▶</button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="tl-row tl-gap">
        <button type="button" className="tl-btn" disabled={busy || !changed} onClick={save}>{busy ? 'Working…' : `Save ${plan.length} page${plan.length === 1 ? '' : 's'}`}</button>
        <button type="button" className="tl-btn secondary" disabled={!changed} onClick={reset}>Undo all changes</button>
        <span className="tl-muted">{plan.length} page{plan.length === 1 ? '' : 's'} (was {file.pages})</span>
      </div>
    </>
  );
}
