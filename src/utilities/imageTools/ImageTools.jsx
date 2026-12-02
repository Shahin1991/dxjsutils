import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { FileDrop } from '../../components/FileDrop';
import { saveFile, saveFiles } from '../../utils/files';
import { ASPECTS, clampCrop, cropFromDrag, drawPlan } from './utils/transform';
import { fitToSize } from './utils/targetSize';

const FORMATS = [['image/png', 'PNG', 'png'], ['image/jpeg', 'JPEG', 'jpg'], ['image/webp', 'WebP', 'webp']];

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not read ${file.name}`));
    };
    img.src = url;
  });
}

// Draws the image through the crop / rotate / flip / resize plan and encodes it. <img> applies
// EXIF orientation, so photos come out the right way up; re-encoding drops their metadata.
async function render(file, mime, quality, options) {
  const { img, url } = await loadImage(file);
  try {
    return await renderImage(img, mime, quality, options);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function renderImage(img, mime, quality, options) {
  const plan = drawPlan(img.naturalWidth, img.naturalHeight, options);
  const canvas = document.createElement('canvas');
  canvas.width = plan.canvas.w;
  canvas.height = plan.canvas.h;
  const ctx = canvas.getContext('2d');
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(plan.canvas.w / 2, plan.canvas.h / 2);
  ctx.scale(plan.scaleX, plan.scaleY);
  ctx.rotate((plan.angle * Math.PI) / 180);
  const { source: s, draw: d } = plan;
  ctx.drawImage(img, s.x, s.y, s.w, s.h, -d.w / 2, -d.h / 2, d.w, d.h);
  const blob = await new Promise((res) => canvas.toBlob(res, mime, quality));
  if (!blob) throw new Error(`Your browser can't encode ${mime}`);
  return { blob, size: blob.size, width: canvas.width, height: canvas.height };
}

// Decode once, then search for the best quality that fits under the limit.
async function renderUnder(file, mime, limitBytes, options) {
  const { img, url } = await loadImage(file);
  try {
    const fit = await fitToSize((q, scale) => renderImage(img, mime, q, { ...options, scale }), limitBytes, { lossy: mime !== 'image/png' });
    return { ...fit.result, fit };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

function imageFilesFrom(list, prefix) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
  return [...list].filter((f) => f.type.startsWith('image/')).map((f, i) => (
    f.name && f.name !== 'image.png' ? f : new File([f], `${prefix}-${stamp}${i ? `-${i + 1}` : ''}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type })
  ));
}

// Drag on the picture to choose the area to keep. Coordinates are in the image's own pixels.
function CropBox({ file, natural, crop, aspect, onChange }) {
  const [url, setUrl] = useState('');
  const wrap = useRef(null);
  const start = useRef(null);
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const toImage = (e) => {
    const r = wrap.current.getBoundingClientRect();
    return {
      x: Math.min(Math.max(0, ((e.clientX - r.left) / r.width) * natural.w), natural.w),
      y: Math.min(Math.max(0, ((e.clientY - r.top) / r.height) * natural.h), natural.h),
    };
  };
  const down = (e) => {
    e.preventDefault();
    wrap.current.setPointerCapture?.(e.pointerId);
    start.current = toImage(e);
  };
  const move = (e) => {
    if (!start.current) return;
    const end = toImage(e);
    if (Math.abs(end.x - start.current.x) < 2 && Math.abs(end.y - start.current.y) < 2) return;
    onChange(cropFromDrag(start.current, end, ASPECTS[aspect], natural.w, natural.h));
  };
  const up = () => { start.current = null; };
  const pct = (v, total) => `${(v / total) * 100}%`;

  return (
    <div ref={wrap} className="it-crop" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {url && <img src={url} alt="Drag to choose the area to keep" draggable={false} />}
      {crop && (
        <>
          <div className="it-crop-shade" style={{ clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${pct(crop.x, natural.w)} ${pct(crop.y, natural.h)}, ${pct(crop.x, natural.w)} ${pct(crop.y + crop.h, natural.h)}, ${pct(crop.x + crop.w, natural.w)} ${pct(crop.y + crop.h, natural.h)}, ${pct(crop.x + crop.w, natural.w)} ${pct(crop.y, natural.h)}, ${pct(crop.x, natural.w)} ${pct(crop.y, natural.h)})` }} />
          <div className="it-crop-rect" style={{ left: pct(crop.x, natural.w), top: pct(crop.y, natural.h), width: pct(crop.w, natural.w), height: pct(crop.h, natural.h) }} />
        </>
      )}
    </div>
  );
}

export function ImageTools() {
  const [files, setFiles] = useState([]);
  const [format, setFormat] = useState('image/jpeg');
  const [quality, setQuality] = useState(0.8);
  const [resize, setResize] = useState({ mode: 'none', maxW: 1920, maxH: 1080, percent: 50, enlarge: false });
  const [rotate, setRotate] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [cropOn, setCropOn] = useState(false);
  const [aspect, setAspect] = useState('free');
  const [crop, setCrop] = useState(null);
  const [natural, setNatural] = useState(null);
  const [limitOn, setLimitOn] = useState(false);
  const [limitKb, setLimitKb] = useState(200);
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const urls = useRef([]);

  useEffect(() => () => urls.current.forEach(URL.revokeObjectURL), []);

  const single = files.length === 1 ? files[0] : null;
  useEffect(() => {
    setNatural(null);
    setCrop(null);
    if (!single) {
      setCropOn(false);
      return undefined;
    }
    let live = true;
    loadImage(single).then(({ img, url }) => {
      URL.revokeObjectURL(url);
      if (live) setNatural({ w: img.naturalWidth, h: img.naturalHeight });
    }, (e) => live && setError(e.message));
    return () => { live = false; };
  }, [single]);

  const pick = (picked) => {
    setFiles(picked);
    setResults([]);
    setError('');
  };

  // Ctrl/Cmd+V anywhere in the tool adds pasted images (screenshots, copied pictures).
  useEffect(() => {
    const onPaste = (e) => {
      const pasted = imageFilesFrom(e.clipboardData?.files || [], 'pasted');
      if (!pasted.length) return;
      e.preventDefault();
      pick(pasted);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const pasteButton = async () => {
    setError('');
    try {
      const items = await navigator.clipboard.read();
      const blobs = [];
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'));
        // eslint-disable-next-line no-await-in-loop
        if (type) blobs.push(new File([await item.getType(type)], '', { type }));
      }
      if (!blobs.length) throw new Error('There is no picture on the clipboard. Copy an image or take a screenshot first.');
      pick(imageFilesFrom(blobs, 'pasted'));
    } catch (e) {
      setError(e.name === 'NotAllowedError' ? 'Clipboard access was refused. Press Ctrl+V (⌘V on a Mac) instead.' : e.message);
    }
  };

  const ext = FORMATS.find((f) => f[0] === format)[2];
  const options = { crop: cropOn && crop ? crop : null, rotate, flipH, flipV, resize };
  let preview = '';
  if (natural) {
    try {
      const p = drawPlan(natural.w, natural.h, options);
      preview = `${natural.w}×${natural.h} → ${p.canvas.w}×${p.canvas.h}`;
    } catch (e) {
      preview = e.message;
    }
  }

  const convert = async () => {
    setBusy(true);
    setError('');
    urls.current.forEach(URL.revokeObjectURL);
    urls.current = [];
    try {
      const out = [];
      for (const f of files) {
        // eslint-disable-next-line no-await-in-loop
        const r = limitOn ? await renderUnder(f, format, Number(limitKb) * 1024, options) : await render(f, format, quality, options);
        const url = URL.createObjectURL(r.blob);
        urls.current.push(url);
        out.push({ name: `${f.name.replace(/\.[^.]+$/, '')}.${ext}`, blob: r.blob, url, original: f.size, width: r.width, height: r.height, fit: r.fit });
      }
      setResults(out);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  const toPdf = async () => {
    setBusy(true);
    setError('');
    try {
      const pdf = await PDFDocument.create();
      for (const f of files) {
        // Normalise everything to PNG/JPEG, which pdf-lib can embed.
        const mime = f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
        // eslint-disable-next-line no-await-in-loop
        const { blob } = await render(f, mime, quality, options);
        // eslint-disable-next-line no-await-in-loop
        const bytes = new Uint8Array(await blob.arrayBuffer());
        // eslint-disable-next-line no-await-in-loop
        const image = mime === 'image/jpeg' ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes);
        const page = pdf.addPage([image.width, image.height]);
        page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
      }
      const data = await pdf.save();
      await saveFile('images.pdf', new Blob([data], { type: 'application/pdf' }));
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  const lossy = format !== 'image/png';
  const setR = (patch) => setResize((r) => ({ ...r, ...patch }));
  const cropField = (key, value) => setCrop((c) => clampCrop({ ...(c || { x: 0, y: 0, w: natural.w, h: natural.h }), [key]: Number(value) || 0 }, natural.w, natural.h));

  return (
    <div className="it-container">
      <h2 className="it-title">🖼️ Image Tools</h2>
      <p className="it-desc">Resize, crop, rotate, convert and compress images, or combine them into a PDF. Paste a screenshot with Ctrl+V (⌘V). Everything runs on your device.</p>
      <div className="it-panel">
        <div className="it-row">
          <FileDrop accept="image/*" multiple onFiles={pick} hint="Drop images here or" />
          <button type="button" className="it-btn secondary" onClick={pasteButton}>📋 Paste image</button>
        </div>
        {files.length > 0 && <div className="it-muted it-gap">{files.length} file(s): {files.map((f) => `${f.name} (${kb(f.size)})`).join(', ')}</div>}
      </div>

      {files.length > 0 && (
        <div className="it-panel">
          <div className="it-row">
            <label>Resize
              <select value={resize.mode} onChange={(e) => setR({ mode: e.target.value })}>
                <option value="none">Keep size</option>
                <option value="fit">Fit inside</option>
                <option value="percent">By percentage</option>
              </select>
            </label>
            {resize.mode === 'fit' && (
              <>
                <label>Width <input type="number" min={1} value={resize.maxW} onChange={(e) => setR({ maxW: e.target.value })} style={{ width: 80 }} /></label>
                <label>Height <input type="number" min={1} value={resize.maxH} onChange={(e) => setR({ maxH: e.target.value })} style={{ width: 80 }} /></label>
                <label><input type="checkbox" checked={resize.enlarge} onChange={(e) => setR({ enlarge: e.target.checked })} /> Enlarge smaller images</label>
              </>
            )}
            {resize.mode === 'percent' && (
              <label><input type="number" min={1} max={1000} value={resize.percent} onChange={(e) => setR({ percent: e.target.value })} style={{ width: 70 }} /> %</label>
            )}
          </div>
          <div className="it-row it-gap">
            <span>Turn</span>
            <button type="button" className="it-btn secondary" onClick={() => setRotate((r) => (r + 270) % 360)} aria-label="Rotate left">⟲ Left</button>
            <button type="button" className="it-btn secondary" onClick={() => setRotate((r) => (r + 90) % 360)} aria-label="Rotate right">⟳ Right</button>
            <span className="it-muted">{rotate}°</span>
            <label><input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} /> Mirror left–right</label>
            <label><input type="checkbox" checked={flipV} onChange={(e) => setFlipV(e.target.checked)} /> Flip upside down</label>
          </div>
          <div className="it-row it-gap">
            <label><input type="checkbox" checked={cropOn} disabled={!single} onChange={(e) => setCropOn(e.target.checked)} /> Crop</label>
            {!single && <span className="it-muted">Cropping works on one image at a time.</span>}
            {cropOn && natural && (
              <>
                <label>Shape
                  <select value={aspect} onChange={(e) => { setAspect(e.target.value); setCrop(null); }}>
                    {Object.keys(ASPECTS).map((a) => <option key={a} value={a}>{a === 'free' ? 'Any' : a}</option>)}
                  </select>
                </label>
                {['x', 'y', 'w', 'h'].map((k) => (
                  <label key={k}>{{ x: 'Left', y: 'Top', w: 'Width', h: 'Height' }[k]} <input type="number" min={0} value={crop ? crop[k] : { x: 0, y: 0, w: natural.w, h: natural.h }[k]} onChange={(e) => cropField(k, e.target.value)} style={{ width: 76 }} /></label>
                ))}
                <button type="button" className="it-btn secondary" onClick={() => setCrop(null)}>Whole picture</button>
              </>
            )}
          </div>
          {cropOn && natural && <CropBox file={single} natural={natural} crop={crop} aspect={aspect} onChange={setCrop} />}
          {preview && <div className="it-muted it-gap">Size: {preview}</div>}
        </div>
      )}

      <div className="it-panel it-row">
        <label>Format <select value={format} onChange={(e) => setFormat(e.target.value)}>{FORMATS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</select></label>
        <label>Quality {Math.round(quality * 100)}% <input type="range" min="0.1" max="1" step="0.05" value={quality} disabled={!lossy || limitOn} onChange={(e) => setQuality(+e.target.value)} /></label>
        <label><input type="checkbox" checked={limitOn} onChange={(e) => setLimitOn(e.target.checked)} /> Keep under <input type="number" min={1} value={limitKb} disabled={!limitOn} onChange={(e) => setLimitKb(e.target.value)} style={{ width: 70 }} /> KB</label>
        <button type="button" className="it-btn" disabled={!files.length || busy} onClick={convert}>{busy ? 'Working…' : 'Convert'}</button>
        <button type="button" className="it-btn secondary" disabled={!files.length || busy} onClick={toPdf}>Export as PDF</button>
      </div>
      {error && <p className="it-err">⚠ {error}</p>}
      {results.length > 0 && (
        <div className="it-panel">
          <table className="it-table">
            <thead><tr><th aria-label="Preview" /><th>File</th><th>Size</th><th>Dimensions</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.name}>
                  <td><img src={r.url} alt="" className="it-thumb" /></td>
                  <td>{r.name}</td>
                  <td>
                    {kb(r.original)} → {kb(r.blob.size)}
                    {r.fit && (r.fit.met
                      ? <div className="it-muted">{r.fit.scale < 1 ? `quality ${Math.round(r.fit.quality * 100)}%, shrunk to ${Math.round(r.fit.scale * 100)}%` : `quality ${Math.round(r.fit.quality * 100)}%`}</div>
                      : <div className="it-err">Could not get under {limitKb} KB; this is the smallest possible.</div>)}
                  </td>
                  <td>{r.width}×{r.height}</td>
                  <td><button type="button" className="it-btn secondary" onClick={() => saveFile(r.name, r.blob)}>Save</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {results.length > 1 && (
            <div className="it-row it-gap">
              <button type="button" className="it-btn" onClick={() => saveFiles(results.map((r) => ({ name: r.name, content: r.blob })))}>Save all {results.length}</button>
            </div>
          )}
          <p className="it-muted it-gap">Converted images carry no camera or location metadata.</p>
        </div>
      )}
    </div>
  );
}
