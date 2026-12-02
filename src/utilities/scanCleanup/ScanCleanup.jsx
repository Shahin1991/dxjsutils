import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { FileDrop } from '../../components/FileDrop';
import { saveFile, saveFiles } from '../../utils/files';
import { ENHANCE_MODES, defaultQuad, enhance, outputSize, placeOnPage, warp } from './utils/scan';

const LABELS = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
const SOURCE_MAX = 3200; // longest side kept from the photo while working
let nextId = 1;

// The photo as pixels, capped in size; EXIF orientation applied.
async function readPixels(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, SOURCE_MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c.getContext('2d').getImageData(0, 0, c.width, c.height);
}

// Straighten, clean up and turn one page; returns a canvas.
function process(page, mode, maxSide) {
  const src = page.pixels;
  const quad = page.quad.map(([x, y]) => [x * src.width, y * src.height]);
  const { w, h } = outputSize(quad, maxSide);
  const img = enhance(warp(src, quad, w, h), mode);
  const flat = document.createElement('canvas');
  flat.width = w;
  flat.height = h;
  flat.getContext('2d').putImageData(new ImageData(img.data, w, h), 0, 0);
  if (!page.rotate) return flat;
  const sideways = page.rotate % 180 !== 0;
  const out = document.createElement('canvas');
  out.width = sideways ? h : w;
  out.height = sideways ? w : h;
  const ctx = out.getContext('2d');
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((page.rotate * Math.PI) / 180);
  ctx.drawImage(flat, -w / 2, -h / 2);
  return out;
}

// The photo with four draggable corners.
function CornerPicker({ page, onChange }) {
  const wrap = useRef(null);
  const [active, setActive] = useState(null);
  const at = (e) => {
    const r = wrap.current.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const move = (e) => {
    if (active === null) return;
    onChange(page.quad.map((q, i) => (i === active ? at(e) : q)));
  };
  const key = (e, i) => {
    const step = e.shiftKey ? 0.02 : 0.004;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    onChange(page.quad.map((q, k) => (k === i ? [Math.min(1, Math.max(0, q[0] + d[0])), Math.min(1, Math.max(0, q[1] + d[1]))] : q)));
  };
  const pts = page.quad.map(([x, y]) => `${x * 100},${y * 100}`).join(' ');
  return (
    <div ref={wrap} className="sc-picker" onPointerMove={move} onPointerUp={() => setActive(null)} onPointerCancel={() => setActive(null)}>
      <img src={page.url} alt="The page, with four corner handles to drag onto its corners" draggable={false} />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="sc-shape" aria-hidden="true">
        <polygon points={pts} vectorEffect="non-scaling-stroke" />
      </svg>
      {page.quad.map(([x, y], i) => (
        <button key={LABELS[i]} type="button" className="sc-handle" style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
          aria-label={`${LABELS[i]} corner. Arrow keys move it.`}
          onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setActive(i); }}
          onKeyDown={(e) => key(e, i)} />
      ))}
    </div>
  );
}

export function ScanCleanup() {
  const [pages, setPages] = useState([]);
  const [sel, setSel] = useState(null);
  const [mode, setMode] = useState('color');
  const [size, setSize] = useState('a4');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const preview = useRef(null);
  const page = pages.find((p) => p.id === sel);

  useEffect(() => () => pages.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async (files) => {
    setMsg(null);
    setBusy(true);
    const added = [];
    for (const f of files) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const pixels = await readPixels(f);
        added.push({ id: nextId++, name: f.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f), pixels, quad: defaultQuad(), rotate: 0 });
      } catch (e) {
        setMsg({ error: `${f.name}: could not be opened as a picture` });
      }
    }
    setPages((cur) => [...cur, ...added]);
    if (added.length) setSel(added[0].id);
    setBusy(false);
  };

  const patch = (id, change) => setPages((cur) => cur.map((p) => (p.id === id ? { ...p, ...change } : p)));
  const removePage = (id) => {
    setPages((cur) => {
      const gone = cur.find((p) => p.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      const next = cur.filter((p) => p.id !== id);
      if (sel === id) setSel(next[0]?.id ?? null);
      return next;
    });
  };

  // Live preview of the selected page.
  useEffect(() => {
    if (!page || !preview.current) return undefined;
    const t = setTimeout(() => {
      try {
        const out = process(page, mode, 900);
        const c = preview.current;
        c.width = out.width;
        c.height = out.height;
        c.getContext('2d').drawImage(out, 0, 0);
        setMsg((m) => (m?.preview ? null : m));
      } catch (e) {
        setMsg({ error: e.message, preview: true });
      }
    }, 120);
    return () => clearTimeout(t);
  }, [page, mode]);

  const encode = (canvas) => new Promise((res, rej) => {
    const png = mode === 'bw';
    canvas.toBlob((b) => (b ? res({ blob: b, png }) : rej(new Error('The page image could not be made'))), png ? 'image/png' : 'image/jpeg', 0.88);
  });

  const savePdf = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const pdf = await PDFDocument.create();
      for (const p of pages) {
        // eslint-disable-next-line no-await-in-loop
        const { blob, png } = await encode(process(p, mode, 2480));
        // eslint-disable-next-line no-await-in-loop
        const bytes = new Uint8Array(await blob.arrayBuffer());
        // eslint-disable-next-line no-await-in-loop
        const image = png ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
        const pl = placeOnPage(image.width, image.height, size);
        pdf.addPage([pl.pageW, pl.pageH]).drawImage(image, { x: pl.x, y: pl.y, width: pl.width, height: pl.height });
      }
      const data = await pdf.save();
      const saved = await saveFile(`${pages.length === 1 ? pages[0].name : 'scan'}-clean.pdf`, new Blob([data], { type: 'application/pdf' }));
      if (saved.ok) setMsg({ ok: `Saved ${saved.name}` });
    } catch (e) {
      setMsg({ error: e.message });
    }
    setBusy(false);
  };

  const saveImages = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const files = [];
      for (const p of pages) {
        // eslint-disable-next-line no-await-in-loop
        const { blob, png } = await encode(process(p, mode, 2480));
        files.push({ name: `${p.name}-clean.${png ? 'png' : 'jpg'}`, content: blob });
      }
      const saved = files.length === 1 ? await saveFile(files[0].name, files[0].content) : await saveFiles(files);
      if (saved.ok) setMsg({ ok: `Saved ${files.length} image${files.length === 1 ? '' : 's'}` });
    } catch (e) {
      setMsg({ error: e.message });
    }
    setBusy(false);
  };

  return (
    <div className="it-container">
      <h2 className="it-title">📑 Scan Cleanup</h2>
      <p className="it-desc">Turn photos of paper into clean, straight scans. Mark the page's four corners, pick a clean-up style, and save a PDF. Everything runs on your device.</p>
      <div className="it-panel">
        <FileDrop accept="image/*" multiple onFiles={add} hint="Drop photos of pages here or" />
        {busy && !pages.length && <span className="it-muted">Opening…</span>}
        {msg?.error && <p className="it-err">⚠ {msg.error}</p>}
        {msg?.ok && <p className="it-muted">✓ {msg.ok}</p>}
      </div>
      {pages.length > 0 && (
        <>
          <div className="it-panel">
            <div className="it-row" role="tablist" aria-label="Pages">
              {pages.map((p, i) => (
                <button key={p.id} type="button" role="tab" aria-selected={p.id === sel} className={`it-btn ${p.id === sel ? '' : 'secondary'}`} onClick={() => setSel(p.id)}>Page {i + 1}</button>
              ))}
            </div>
          </div>
          {page && (
            <div className="sc-layout">
              <div className="it-panel">
                <strong>1. Mark the corners</strong>
                <p className="it-muted">Drag each dot onto a corner of the paper (or focus it and use the arrow keys).</p>
                <CornerPicker page={page} onChange={(quad) => patch(page.id, { quad })} />
                <div className="it-row it-gap">
                  <button type="button" className="it-btn secondary" onClick={() => patch(page.id, { quad: defaultQuad(0) })}>Whole photo</button>
                  <button type="button" className="it-btn secondary" onClick={() => patch(page.id, { quad: defaultQuad() })}>Reset corners</button>
                  <button type="button" className="it-btn secondary" onClick={() => patch(page.id, { rotate: (page.rotate + 90) % 360 })}>⟳ Turn</button>
                  <button type="button" className="it-btn secondary" onClick={() => removePage(page.id)}>🗑 Remove page</button>
                </div>
              </div>
              <div className="it-panel">
                <strong>2. Clean-up</strong>
                <div className="it-row">
                  <label>Style
                    <select value={mode} onChange={(e) => setMode(e.target.value)}>
                      {Object.entries(ENHANCE_MODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </label>
                </div>
                <div className="sc-preview"><canvas ref={preview} aria-label="Preview of the cleaned page" /></div>
              </div>
            </div>
          )}
          <div className="it-panel it-row">
            <label>Page size
              <select value={size} onChange={(e) => setSize(e.target.value)}>
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
                <option value="fit">Same as the scan</option>
              </select>
            </label>
            <button type="button" className="it-btn" disabled={busy} onClick={savePdf}>{busy ? 'Working…' : `Save PDF (${pages.length} page${pages.length === 1 ? '' : 's'})`}</button>
            <button type="button" className="it-btn secondary" disabled={busy} onClick={saveImages}>Save as images</button>
          </div>
        </>
      )}
    </div>
  );
}
