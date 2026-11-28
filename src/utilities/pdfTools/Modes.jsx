import React, { useEffect, useState } from 'react';
import { CopyButton } from '../../components/CopyButton';
import { saveFile, saveFiles } from '../../utils/files';
import { METADATA_FIELDS, addPageNumbers, addWatermark, readMetadata, splitPdf, writeMetadata } from './utils/pdf';
import { NUMBER_FORMATS, POSITIONS, pageLabel } from './utils/layout';
import { formatBytes, parsePageRanges, parsePartGroups, partName, splitEvery } from './utils/pages';
import { pagesToText } from './utils/text';

// Options and actions for the single-file modes added in PDF Tools v2. Each gets the loaded file
// ({ name, bytes, pages }) and run(work): run shows progress and errors, and shows the string
// work() resolves to as the success message.

export const baseName = (name) => name.replace(/\.pdf$/i, '');
const pdfBlob = (bytes) => new Blob([bytes], { type: 'application/pdf' });

function PagesField({ id, value, onChange, total, label = 'Pages' }) {
  return (
    <label className="tl-check" htmlFor={id}>
      {label}
      <input id={id} type="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder="e.g. 1-3, 5, 8-" style={{ width: 160 }} />
      <span className="tl-muted">of {total} (1- means all)</span>
    </label>
  );
}

export function SplitMode({ file, run, busy }) {
  const [how, setHow] = useState('every');
  const [every, setEvery] = useState(1);
  const [parts, setParts] = useState('');
  let preview = '';
  try {
    const groups = how === 'every' ? splitEvery(every, file.pages) : parsePartGroups(parts, file.pages);
    preview = `${groups.length} file${groups.length === 1 ? '' : 's'}`;
  } catch (e) {
    preview = '';
  }
  const go = () => run(async () => {
    const groups = how === 'every' ? splitEvery(every, file.pages) : parsePartGroups(parts, file.pages);
    if (groups.length < 2) throw new Error('That gives only one file. Use Extract pages to keep some pages, or choose smaller parts.');
    const outs = await splitPdf(file.bytes, groups);
    const saved = await saveFiles(outs.map((bytes, i) => ({ name: partName(baseName(file.name), i, outs.length), content: pdfBlob(bytes) })));
    return saved.ok ? `Split ${file.name} into ${outs.length} files` : null;
  });
  return (
    <>
      <div className="tl-row tl-gap">
        <label className="tl-check"><input type="radio" name="pdf-split" checked={how === 'every'} onChange={() => setHow('every')} /> Every</label>
        <input type="number" min={1} max={file.pages} value={every} onChange={(e) => setEvery(e.target.value)} aria-label="Pages per file" style={{ width: 70 }} disabled={how !== 'every'} />
        <span>page{Number(every) === 1 ? '' : 's'}</span>
      </div>
      <div className="tl-row tl-gap">
        <label className="tl-check"><input type="radio" name="pdf-split" checked={how === 'parts'} onChange={() => setHow('parts')} /> Into these parts</label>
        <input type="text" value={parts} onChange={(e) => { setParts(e.target.value); setHow('parts'); }} placeholder="e.g. 1-3, 4-10, 11-" aria-label="Parts" style={{ width: 220 }} />
        <span className="tl-muted">each comma-separated range becomes one file</span>
      </div>
      <div className="tl-row tl-gap">
        <button type="button" className="tl-btn" disabled={busy || !preview} onClick={go}>{busy ? 'Working…' : `Split into ${preview || '…'}`}</button>
      </div>
    </>
  );
}

export function NumbersMode({ file, run, busy }) {
  const [pages, setPages] = useState('1-');
  const [format, setFormat] = useState('pageOf');
  const [position, setPosition] = useState('bottom-center');
  const [start, setStart] = useState(1);
  const [size, setSize] = useState(11);
  const go = () => run(async () => {
    const out = await addPageNumbers(file.bytes, { pages: parsePageRanges(pages, file.pages), format, position, start: Number(start) || 1, size: Number(size) || 11 });
    const saved = await saveFile(`${baseName(file.name)}-numbered.pdf`, pdfBlob(out));
    return saved.ok ? `Saved ${saved.name} (${formatBytes(out.length)})` : null;
  });
  return (
    <>
      <div className="tl-row tl-gap">
        <PagesField id="pdf-num-pages" value={pages} onChange={setPages} total={file.pages} label="Number these pages" />
      </div>
      <div className="tl-row tl-gap">
        <label className="tl-check">Style
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            {Object.keys(NUMBER_FORMATS).map((f) => <option key={f} value={f}>{pageLabel(f, 3, 12)}</option>)}
          </select>
        </label>
        <label className="tl-check">Position
          <select value={position} onChange={(e) => setPosition(e.target.value)}>
            {POSITIONS.map((p) => <option key={p} value={p}>{p.replace('-', ' ')}</option>)}
          </select>
        </label>
        <label className="tl-check">First number <input type="number" min={1} value={start} onChange={(e) => setStart(e.target.value)} style={{ width: 70 }} /></label>
        <label className="tl-check">Size <input type="number" min={6} max={48} value={size} onChange={(e) => setSize(e.target.value)} style={{ width: 60 }} /> pt</label>
      </div>
      <div className="tl-row tl-gap">
        <button type="button" className="tl-btn" disabled={busy} onClick={go}>{busy ? 'Working…' : 'Add page numbers & save'}</button>
      </div>
    </>
  );
}

export function WatermarkMode({ file, run, busy }) {
  const [pages, setPages] = useState('1-');
  const [text, setText] = useState('CONFIDENTIAL');
  const [opacity, setOpacity] = useState(20);
  const [angle, setAngle] = useState(45);
  const [size, setSize] = useState(60);
  const go = () => run(async () => {
    const out = await addWatermark(file.bytes, { pages: parsePageRanges(pages, file.pages), text, opacity: opacity / 100, angle, size: Number(size) || 60 });
    const saved = await saveFile(`${baseName(file.name)}-watermarked.pdf`, pdfBlob(out));
    return saved.ok ? `Saved ${saved.name} (${formatBytes(out.length)})` : null;
  });
  return (
    <>
      <div className="tl-row tl-gap">
        <label className="tl-check">Text <input type="text" value={text} onChange={(e) => setText(e.target.value)} maxLength={80} style={{ width: 240 }} /></label>
        <PagesField id="pdf-wm-pages" value={pages} onChange={setPages} total={file.pages} />
      </div>
      <div className="tl-row tl-gap">
        <label className="tl-check">Strength <input type="range" min={5} max={60} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} /> {opacity}%</label>
        <label className="tl-check">Direction
          <select value={angle} onChange={(e) => setAngle(Number(e.target.value))}>
            <option value={45}>Diagonal up</option>
            <option value={-45}>Diagonal down</option>
            <option value={0}>Across</option>
          </select>
        </label>
        <label className="tl-check">Largest size <input type="number" min={12} max={200} value={size} onChange={(e) => setSize(e.target.value)} style={{ width: 70 }} /> pt</label>
      </div>
      <p className="tl-muted tl-gap">Long text is made smaller so it fits each page. Only Western European letters are supported for now.</p>
      <div className="tl-row tl-gap">
        <button type="button" className="tl-btn" disabled={busy || !text.trim()} onClick={go}>{busy ? 'Working…' : 'Add watermark & save'}</button>
      </div>
    </>
  );
}

export function MetadataMode({ file, run, busy }) {
  const [meta, setMeta] = useState(null);
  const [fields, setFields] = useState({});
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setMeta(null);
    readMetadata(file.bytes).then((m) => {
      if (!live) return;
      setMeta(m);
      setFields(Object.fromEntries(METADATA_FIELDS.map(([k]) => [k, m[k]])));
    }, (e) => live && setError(e.message));
    return () => { live = false; };
  }, [file]);
  if (error) return <div className="tl-err tl-gap">⚠ {error}</div>;
  if (!meta) return <p className="tl-muted tl-gap">Reading…</p>;
  const save = (strip) => run(async () => {
    const out = await writeMetadata(file.bytes, fields, { strip });
    const saved = await saveFile(`${baseName(file.name)}-${strip ? 'clean' : 'edited'}.pdf`, pdfBlob(out));
    return saved.ok ? `Saved ${saved.name}${strip ? ' with all document properties removed' : ''}` : null;
  });
  return (
    <>
      <table className="tl-table tl-gap">
        <tbody>
          {METADATA_FIELDS.map(([k, label]) => (
            <tr key={k}>
              <th scope="row"><label htmlFor={`pdf-meta-${k}`}>{label}</label></th>
              <td><input id={`pdf-meta-${k}`} type="text" value={fields[k] ?? ''} onChange={(e) => setFields((f) => ({ ...f, [k]: e.target.value }))} style={{ width: '100%' }} /></td>
            </tr>
          ))}
          <tr><th scope="row">Created</th><td>{meta.created ? new Date(meta.created).toLocaleString() : <span className="tl-muted">not set</span>}</td></tr>
          <tr><th scope="row">Last changed</th><td>{meta.modified ? new Date(meta.modified).toLocaleString() : <span className="tl-muted">not set</span>}</td></tr>
        </tbody>
      </table>
      {meta.hasXmp && <p className="tl-muted tl-gap">This PDF also carries an XMP metadata block, which may repeat these details. Remove all properties deletes it too.</p>}
      <div className="tl-row tl-gap">
        <button type="button" className="tl-btn" disabled={busy} onClick={() => save(false)}>Save with these properties</button>
        <button type="button" className="tl-btn secondary" disabled={busy} onClick={() => save(true)}>Remove all properties & save</button>
      </div>
      <p className="tl-muted tl-gap">Properties can reveal who wrote a document and with what software. Pages are not changed.</p>
    </>
  );
}

export function ImagesMode({ file, run, busy }) {
  const [pages, setPages] = useState('1-');
  const [format, setFormat] = useState('png');
  const [dpi, setDpi] = useState(150);
  const [progress, setProgress] = useState('');
  const go = () => run(async () => {
    const idx = parsePageRanges(pages, file.pages);
    const { renderPages } = await import('./utils/render');
    const images = await renderPages(file.bytes, [...new Set(idx)], { format, dpi }, (done, total) => setProgress(`Page ${done} of ${total}…`));
    setProgress('');
    const ext = format === 'jpeg' ? 'jpg' : 'png';
    const width = String(file.pages).length;
    const named = images.map((im) => ({ name: `${baseName(file.name)}-page-${String(im.index + 1).padStart(width, '0')}.${ext}`, content: im.blob }));
    const saved = named.length === 1 ? await saveFile(named[0].name, named[0].content) : await saveFiles(named);
    return saved.ok ? `Saved ${named.length} image${named.length === 1 ? '' : 's'}` : null;
  });
  return (
    <>
      <div className="tl-row tl-gap">
        <PagesField id="pdf-img-pages" value={pages} onChange={setPages} total={file.pages} />
      </div>
      <div className="tl-row tl-gap">
        <label className="tl-check">Format
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            <option value="png">PNG (sharp text)</option>
            <option value="jpeg">JPEG (smaller, for photos)</option>
          </select>
        </label>
        <label className="tl-check">Quality
          <select value={dpi} onChange={(e) => setDpi(Number(e.target.value))}>
            <option value={72}>Screen (72 dpi)</option>
            <option value={150}>Standard (150 dpi)</option>
            <option value={300}>Print (300 dpi)</option>
          </select>
        </label>
      </div>
      <div className="tl-row tl-gap">
        <button type="button" className="tl-btn" disabled={busy} onClick={go}>{busy ? progress || 'Working…' : 'Make images & save'}</button>
      </div>
    </>
  );
}

export function TextMode({ file, run, busy }) {
  const [text, setText] = useState(null);
  useEffect(() => setText(null), [file]);
  const go = () => run(async () => {
    const { extractText } = await import('./utils/render');
    const pages = await extractText(file.bytes);
    const empty = pages.every((p) => !p.trim());
    setText(empty ? '' : pagesToText(pages));
    return empty ? null : `Read the text of ${pages.length} page${pages.length === 1 ? '' : 's'}`;
  });
  return (
    <>
      <div className="tl-row tl-gap">
        <button type="button" className="tl-btn" disabled={busy} onClick={go}>{busy ? 'Reading…' : 'Extract text'}</button>
      </div>
      {text === '' && <p className="tl-gap">No text found. This PDF is probably scanned pages (pictures of text), which have no text to extract.</p>}
      {text && (
        <>
          <textarea className="tl-textarea tl-gap" value={text} readOnly rows={16} aria-label="Extracted text" />
          <div className="tl-row tl-gap">
            <CopyButton text={text} label="Copy text" />
            <button type="button" className="tl-btn secondary" onClick={() => saveFile(`${baseName(file.name)}.txt`, text, 'text/plain')}>Save as .txt</button>
          </div>
        </>
      )}
    </>
  );
}
