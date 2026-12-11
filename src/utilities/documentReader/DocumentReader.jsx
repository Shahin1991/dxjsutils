import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CopyButton } from '../../components/CopyButton';
import { FileDrop } from '../../components/FileDrop';
import { saveFile } from '../../utils/files';
import { handoff } from '../../utils/handoff';
import { useToolState } from '../../utils/toolState';
import { Camera } from './Camera';
import { extractFields } from './utils/extract';
import { dueDatesDraft, expenseDraft } from './utils/handoff';

// Only the first pages of a PDF are read: each page takes several seconds.
const MAX_PDF_PAGES = 10;
const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
const LANGUAGE_CHOICES = [['eng', 'English'], ['ara+eng', 'Arabic and English']];

const fmtMoney = (a) => `${a.currency ? `${a.currency} ` : ''}${a.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Group({ title, rows }) {
  if (!rows.length) return null;
  return (
    <div className="dr-group">
      <h3 className="dr-group-title">{title}</h3>
      <table className="tl-table">
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.copy}-${i}`}>
              <th scope="row">{r.label}</th>
              <td><code>{r.value}</code>{r.note && <span className="tl-muted"> {r.note}</span>}</td>
              <td><CopyButton text={r.copy} label="" title={`Copy ${r.label}`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function groupsFor(f) {
  return [
    ['Amounts', f.amounts.map((a) => ({ label: a === f.total ? 'Total' : a.label === 'tax' ? 'Tax' : 'Amount', value: fmtMoney(a), copy: String(a.value), note: a.raw !== fmtMoney(a) ? `(read as "${a.raw}")` : '' }))],
    ['Dates', f.dates.map((d) => ({ label: 'Date', value: d.iso, copy: d.iso, note: `(read as "${d.raw}")` }))],
    ['Reference numbers', f.references.map((r) => ({ label: r.label, value: r.value, copy: r.value }))],
    ['Identity and tax numbers', [
      ...f.emiratesIds.map((v) => ({ label: 'Emirates ID', value: v, copy: v, note: '(pattern only; check the digits)' })),
      ...f.taxNumbers.map((v) => ({ label: 'Tax registration (TRN)', value: v, copy: v })),
    ]],
    ['Bank details', f.ibans.map((v) => ({ label: 'IBAN', value: v.replace(/(.{4})/g, '$1 ').trim(), copy: v, note: '(check digits pass)' }))],
    ['Contact', [
      ...f.phones.map((v) => ({ label: 'Phone', value: v, copy: v })),
      ...f.emails.map((v) => ({ label: 'Email', value: v, copy: v })),
      ...f.urls.map((v) => ({ label: 'Web', value: v, copy: v })),
    ]],
  ];
}

export function DocumentReader() {
  // Scanned documents are personal, so nothing is saved to disk. The text is kept in memory while the
  // app is open, so you can send it to one tool, come back and send it to another. Pictures are not kept.
  const [pages, setPages] = useState([]); // { id, label, url }
  const [text, setText] = useToolState('text', '');
  const [confidence, setConfidence] = useToolState('confidence', null);
  const [busy, setBusy] = useState(null); // { label, progress }
  const [error, setError] = useState('');
  const [language, setLanguage] = useState('eng');
  const [enhance, setEnhance] = useState(true);
  const [dateOrder, setDateOrder] = useState('dmy');
  const [camera, setCamera] = useState(false);
  const urls = useRef([]);
  const run = useRef(0); // lets a newer read cancel the display of an older one

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const fields = useMemo(() => extractFields(text, { dateOrder }), [text, dateOrder]);
  const groups = groupsFor(fields).filter(([, rows]) => rows.length);
  const dueDraft = useMemo(() => dueDatesDraft(fields), [fields]);
  const spendDraft = useMemo(() => expenseDraft(fields), [fields]);

  const readSources = async (files) => {
    const id = run.current + 1;
    run.current = id;
    setError('');
    setCamera(false);
    setBusy({ label: 'Starting…', progress: 0 });
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current = [];
    setPages([]);
    setText('');
    setConfidence(null);
    try {
      // Expand PDFs into one picture per page.
      const images = [];
      let note = '';
      for (const f of files) {
        if (isPdf(f)) {
          setBusy({ label: `Opening ${f.name}…`, progress: 0 });
          const [{ renderPages }, { PDFDocument }] = await Promise.all([import('../pdfTools/utils/render'), import('pdf-lib')]);
          const bytes = new Uint8Array(await f.arrayBuffer());
          let count;
          try {
            count = (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
          } catch (e) {
            throw new Error(`${f.name} could not be read as a PDF`);
          }
          const indexes = Array.from({ length: Math.min(count, MAX_PDF_PAGES) }, (_, i) => i);
          // eslint-disable-next-line no-await-in-loop
          const rendered = await renderPages(bytes, indexes, { format: 'png', dpi: 200 });
          rendered.forEach((r) => images.push({ blob: r.blob, label: `${f.name}, page ${r.index + 1}` }));
          if (count > MAX_PDF_PAGES) note = `Only the first ${MAX_PDF_PAGES} of ${count} pages in ${f.name} were read.`;
        } else {
          images.push({ blob: f, label: f.name || 'Photo' });
        }
      }
      const [{ prepareImage }, { recognise }] = await Promise.all([import('./utils/prepare'), import('./utils/ocr')]);
      const shown = images.map((im, i) => {
        const url = URL.createObjectURL(im.blob);
        urls.current.push(url);
        return { id: `${i}-${im.label}`, label: im.label, url };
      });
      setPages(shown);
      const texts = [];
      const scores = [];
      for (const [i, im] of images.entries()) {
        const label = images.length > 1 ? `Reading ${i + 1} of ${images.length}` : 'Reading';
        setBusy({ label: `${label}: preparing picture…`, progress: i / images.length });
        // eslint-disable-next-line no-await-in-loop
        const canvas = await prepareImage(im.blob, { enhance });
        // eslint-disable-next-line no-await-in-loop
        const out = await recognise(canvas, language, (p) => run.current === id && setBusy({ label: `${label}: reading text…`, progress: (i + p) / images.length }));
        texts.push(out.text);
        scores.push(out.confidence);
      }
      if (run.current !== id) return;
      setText(texts.filter(Boolean).join('\n\n'));
      setConfidence(Math.round(scores.reduce((a, b) => a + b, 0) / scores.length));
      if (note) setError(note);
      if (!texts.some(Boolean)) setError('No text was found. Try a sharper, better-lit picture, or switch the language.');
    } catch (e) {
      if (run.current === id) setError(e?.message || 'The document could not be read');
    } finally {
      if (run.current === id) setBusy(null);
    }
  };

  useEffect(() => {
    const onPaste = (e) => {
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (!files.length || e.target.closest?.('textarea,input')) return;
      e.preventDefault();
      readSources(files.map((f) => new File([f], 'Pasted image', { type: f.type })));
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }); // re-bound each render so it reads the current language and options

  const saveFields = () => saveFile('document-fields.json', JSON.stringify({
    type: fields.type?.label || null,
    total: fields.total ? { value: fields.total.value, currency: fields.total.currency } : null,
    dates: fields.dates.map((d) => d.iso),
    amounts: fields.amounts.map((a) => ({ value: a.value, currency: a.currency, label: a.label })),
    references: fields.references,
    emiratesIds: fields.emiratesIds,
    taxNumbers: fields.taxNumbers,
    ibans: fields.ibans,
    phones: fields.phones,
    emails: fields.emails,
    urls: fields.urls,
  }, null, 2), 'application/json');

  const lowConfidence = confidence !== null && confidence < 60;

  return (
    <div className="tl-container">
      <h2 className="tl-title">📄 Document Reader</h2>
      <p className="tl-desc">Take a photo of a bill, receipt, invoice, ID card or statement, or open a picture or PDF. The text is read on your device and the useful details are picked out: amounts, dates, reference numbers, IBANs and contacts. Nothing is uploaded or saved to disk.</p>
      <div className="tl-panel">
        <div className="tl-row">
          <button type="button" className="tl-btn" onClick={() => setCamera((c) => !c)} aria-pressed={camera} disabled={!!busy}>📷 {camera ? 'Hide camera' : 'Use camera'}</button>
          <FileDrop accept="image/*,.pdf,application/pdf" multiple onFiles={readSources} hint="Drop pictures or PDFs here or" />
        </div>
        {camera && <Camera onCapture={(blob) => readSources([new File([blob], 'Camera photo.jpg', { type: 'image/jpeg' })])} onClose={() => setCamera(false)} />}
        <div className="tl-row tl-gap">
          <label>Language <select value={language} onChange={(e) => setLanguage(e.target.value)} disabled={!!busy}>{LANGUAGE_CHOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label>Numeric dates <select value={dateOrder} onChange={(e) => setDateOrder(e.target.value)}><option value="dmy">day / month / year</option><option value="mdy">month / day / year</option></select></label>
          <label><input type="checkbox" checked={enhance} onChange={(e) => setEnhance(e.target.checked)} disabled={!!busy} /> Clean up photo first</label>
        </div>
        <p className="tl-muted">You can also paste a screenshot with Ctrl+V (⌘V). Arabic mode reads Arabic and English together and takes longer.</p>
        {busy && (
          <div className="tl-gap" aria-live="polite">
            <progress className="dr-progress" max="1" value={busy.progress} aria-label="Progress" />
            <p className="tl-muted">{busy.label}</p>
          </div>
        )}
        {error && <div className="tl-err tl-gap" role="alert">⚠ {error}</div>}
      </div>

      {pages.length > 0 && (
        <div className="tl-panel dr-pages" aria-label="Pictures read">
          {pages.map((p) => <img key={p.id} src={p.url} alt={p.label} title={p.label} className="dr-thumb" />)}
        </div>
      )}

      {!busy && text && (
        <>
          <div className="tl-panel">
            <div className="tl-row">
              <strong>{fields.type ? `Looks like: ${fields.type.label}` : 'Document type not recognised'}</strong>
              {fields.total && <span>Total <strong>{fmtMoney(fields.total)}</strong></span>}
              {confidence !== null && <span className="tl-muted">Reading confidence {confidence}%</span>}
            </div>
            {lowConfidence && <p className="tl-warn tl-gap">Low confidence: check every value against the document, or retake the photo in better light.</p>}
            <p className="tl-muted">Text recognition makes mistakes, especially with digits. Check amounts, dates and numbers against the original before you rely on them.</p>
          </div>
          {groups.length > 0 ? (
            <div className="tl-panel">{groups.map(([title, rows]) => <Group key={title} title={title} rows={rows} />)}</div>
          ) : (
            <div className="tl-panel"><p className="tl-muted">No amounts, dates or numbers were picked out. The full text is below.</p></div>
          )}
          <div className="tl-panel">
            <strong>Use these details</strong>
            <p className="tl-muted">Opens a form with the details filled in. You check it and save it yourself; nothing is added until you do.</p>
            <div className="tl-row">
              <button type="button" className="tl-btn" disabled={!spendDraft} onClick={() => handoff('expense-manager', { draft: spendDraft })}>💸 Add as an expense</button>
              <button type="button" className="tl-btn" disabled={!dueDraft} onClick={() => handoff('due-dates', { draft: dueDraft })}>
                ⏳ {dueDraft?.kind === 'renewal' ? 'Track the expiry date' : 'Track the due date'}
              </button>
            </div>
            {(!spendDraft || !dueDraft) && (
              <p className="tl-muted tl-gap">
                {!spendDraft && 'An expense needs a total amount. '}
                {!dueDraft && 'A due date needs a date on the document. '}
                Edit the text below if the reader missed one.
              </p>
            )}
          </div>
          <div className="tl-panel">
            <label className="tl-label" htmlFor="dr-text">Text read from the document (edit it to fix mistakes; the details above update)</label>
            <textarea id="dr-text" className="dr-text" value={text} onChange={(e) => setText(e.target.value)} rows={12} spellCheck={false} />
            <div className="tl-row tl-gap">
              <CopyButton text={text} label="Copy text" />
              <button type="button" className="tl-btn secondary" onClick={() => saveFile('document-text.txt', text)}>Save text</button>
              <button type="button" className="tl-btn secondary" onClick={saveFields}>Save details (JSON)</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
