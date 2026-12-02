import React, { useEffect, useRef, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { downloadFile } from '../../utils/clipboard';
import { boxFromDrag, buildRedactedPdf } from './utils/redactPdf';

// One page with its black-out boxes. Drag on the page to add a box; click a box to select it.
function PageView({ pdf, index, boxes, selected, onAdd, onSelect }) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const pageRef = useRef(null);
  const [size, setSize] = useState(null);
  const [drag, setDrag] = useState(null);

  useEffect(() => {
    let task;
    let cancelled = false;
    (async () => {
      const page = await pdf.getPage(index + 1);
      const base = page.getViewport({ scale: 1 });
      const cssWidth = Math.min(wrapRef.current.clientWidth || 800, 900);
      const scale = cssWidth / base.width;
      const ratio = window.devicePixelRatio || 1;
      const vp = page.getViewport({ scale: scale * ratio });
      const c = canvasRef.current;
      if (cancelled || !c) return;
      c.width = vp.width;
      c.height = vp.height;
      setSize({ width: cssWidth, height: base.height * scale });
      task = page.render({ canvasContext: c.getContext('2d'), viewport: vp });
      await task.promise.catch(() => {});
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [pdf, index]);

  const at = (e) => {
    const r = pageRef.current.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const down = (e) => {
    onSelect(null);
    pageRef.current.setPointerCapture?.(e.pointerId);
    const p = at(e);
    setDrag({ a: p, b: p });
  };
  const move = (e) => drag && setDrag({ a: drag.a, b: at(e) });
  const up = () => {
    const box = drag && boxFromDrag(drag.a, drag.b);
    if (box) onAdd(box);
    setDrag(null);
  };
  const css = (b) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` });
  const live = drag && boxFromDrag(drag.a, drag.b, 0);

  return (
    <div ref={wrapRef} className="ps-page-wrap">
      <div ref={pageRef} className="ps-page pr-page" style={size ? { width: size.width, height: size.height } : undefined}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
        <canvas ref={canvasRef} style={size ? { width: size.width, height: size.height } : undefined} />
        {size && boxes.map((b, i) => (
          <div key={i} role="button" tabIndex={0} aria-label={`Black-out box ${i + 1}`} className={`pr-box ${selected === i ? 'selected' : ''}`} style={css(b)}
            onPointerDown={(e) => { e.stopPropagation(); onSelect(i); }} onFocus={() => onSelect(i)} />
        ))}
        {live && <div className="pr-box live" style={css(live)} />}
      </div>
    </div>
  );
}

export function PdfRedact() {
  const [file, setFile] = useState(null); // { name, bytes, pages }
  const [session, setSession] = useState(null); // { doc, rasterize }
  const [page, setPage] = useState(0);
  const [boxes, setBoxes] = useState({}); // pageIndex → [{x,y,w,h}]
  const [selected, setSelected] = useState(null);
  const [dpi, setDpi] = useState(200);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => () => session?.doc.destroy(), [session]);

  const open = async ([f]) => {
    setMsg(null);
    setBusy(true);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { openForRedaction } = await import('./utils/raster');
      const s = await openForRedaction(bytes);
      setFile({ name: f.name, bytes, pages: s.doc.numPages });
      setSession(s);
      setPage(0);
      setBoxes({});
      setSelected(null);
    } catch (e) {
      setMsg({ error: e?.name === 'PasswordException' ? `${f.name}: this PDF is password-protected. Remove the password first.` : `${f.name}: this file could not be read as a PDF` });
    } finally {
      setBusy(false);
    }
  };

  const here = boxes[page] || [];
  const total = Object.values(boxes).reduce((n, l) => n + l.length, 0);
  const pagesHit = Object.keys(boxes).filter((k) => boxes[k].length).length;
  const add = (b) => { setBoxes((cur) => ({ ...cur, [page]: [...(cur[page] || []), b] })); setSelected(here.length); };
  const removeSel = () => {
    if (selected === null) return;
    setBoxes((cur) => ({ ...cur, [page]: cur[page].filter((_, i) => i !== selected) }));
    setSelected(null);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (selected === null || /INPUT|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSel(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const out = await buildRedactedPdf(file.bytes, boxes, (i, list) => session.rasterize(i, list, { dpi }));
      const name = `${file.name.replace(/\.pdf$/i, '')}-redacted.pdf`;
      const saved = await downloadFile(name, new Blob([out], { type: 'application/pdf' }));
      if (saved.ok) setMsg({ ok: `Saved ${saved.name}` });
    } catch (e) {
      setMsg({ error: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tl-container ps-container">
      <h2 className="tl-title">🕶️ Redact PDF</h2>
      <p className="tl-desc">Black out names, numbers and addresses before you share a PDF. Covered pages are turned into pictures, so the hidden text is really gone. Nothing leaves your device.</p>
      <div className="tl-panel">
        <FileDrop accept=".pdf,application/pdf" onFiles={open} hint={file ? `${file.name} · drop another PDF or` : 'Drop a PDF here or'} />
        {busy && !session && <span className="tl-muted">Opening…</span>}
        {msg?.error && <div className="tl-err">⚠ {msg.error}</div>}
        {msg?.ok && <div className="tl-ok">✓ {msg.ok}</div>}
      </div>
      {session && (
        <div className="ps-layout">
          <div className="ps-side">
            <div className="tl-panel">
              <strong>Black-out boxes</strong>
              <p className="tl-muted tl-gap">Drag on the page to cover an area. Click a box to select it; Delete removes it.</p>
              <div className="tl-row tl-gap">
                <button type="button" className="tl-btn secondary" disabled={selected === null} onClick={removeSel}>🗑 Remove box</button>
                <button type="button" className="tl-btn secondary" disabled={!here.length} onClick={() => { setBoxes((c) => ({ ...c, [page]: [] })); setSelected(null); }}>Clear page</button>
              </div>
              <p className="tl-muted tl-gap">{total} box{total === 1 ? '' : 'es'} on {pagesHit} page{pagesHit === 1 ? '' : 's'}.</p>
            </div>
            <div className="tl-panel">
              <label>Sharpness of covered pages
                <select value={dpi} onChange={(e) => setDpi(Number(e.target.value))}>
                  <option value={150}>150 dpi (smaller file)</option>
                  <option value={200}>200 dpi (balanced)</option>
                  <option value={300}>300 dpi (sharpest, large)</option>
                </select>
              </label>
              <button type="button" className="tl-btn tl-gap" onClick={save} disabled={busy || !total}>{busy ? 'Working…' : '⬇ Save redacted PDF'}</button>
              <p className="tl-muted tl-gap">Pages without boxes are kept exactly as they are. Pages with boxes become pictures: their text can no longer be selected or searched.</p>
            </div>
          </div>
          <div className="tl-panel ps-main">
            <div className="tl-row">
              <button type="button" className="tl-btn secondary" disabled={page === 0} onClick={() => { setPage((p) => p - 1); setSelected(null); }} aria-label="Previous page">◀</button>
              <span>Page {page + 1} of {file.pages}</span>
              <button type="button" className="tl-btn secondary" disabled={page >= file.pages - 1} onClick={() => { setPage((p) => p + 1); setSelected(null); }} aria-label="Next page">▶</button>
            </div>
            <PageView pdf={session.doc} index={page} boxes={here} selected={selected} onAdd={add} onSelect={setSelected} />
          </div>
        </div>
      )}
    </div>
  );
}
