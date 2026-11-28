import React, { useEffect, useState } from 'react';
import { CopyButton } from '../../components/CopyButton';
import { FileDrop } from '../../components/FileDrop';
import { handoff } from '../../utils/handoff';
import { describeCode, formatName } from './utils/describe';

// Only the first pages of a PDF are scanned, to keep large documents quick.
const MAX_PDF_PAGES = 20;
const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

function KindDetails({ code }) {
  const d = describeCode(code.text);
  if (d.kind === 'url') {
    return (
      <div className="tl-row tl-gap">
        <span>Web link to <strong>{d.host}</strong></span>
        <button type="button" className="tl-btn secondary" onClick={() => window.open(d.href, '_blank', 'noopener')} title={d.href}>Open in browser</button>
        <span className="tl-muted">Check the site name before you open links from codes you did not make.</span>
      </div>
    );
  }
  if (d.kind === 'wifi') {
    return (
      <table className="tl-table tl-gap">
        <tbody>
          <tr><th scope="row">Wi-Fi network</th><td>{d.network}{d.hidden ? ' (hidden)' : ''}</td><td><CopyButton text={d.network} /></td></tr>
          <tr><th scope="row">Password</th><td><code>{d.password || '(none)'}</code></td><td>{d.password && <CopyButton text={d.password} />}</td></tr>
          <tr><th scope="row">Security</th><td>{d.security}</td><td /></tr>
        </tbody>
      </table>
    );
  }
  if (d.kind === 'boarding-pass') {
    return (
      <div className="tl-row tl-gap">
        <span>Boarding pass{d.name ? ` for ${d.name}` : ''}, {d.legs} flight{d.legs === 1 ? '' : 's'}</span>
        <button type="button" className="tl-btn" onClick={() => handoff('boarding-pass', { text: code.text })}>Open in Boarding Pass Decoder</button>
      </div>
    );
  }
  if (d.kind === 'email') return <p className="tl-gap">Email address: {d.address}</p>;
  if (d.kind === 'phone') return <p className="tl-gap">Phone number: {d.number}</p>;
  if (d.kind === 'contact') return <p className="tl-gap">Contact card</p>;
  return null;
}

export function BarcodeReader() {
  // Scanned content can be personal (boarding passes, Wi-Fi passwords), so nothing is kept.
  const [sources, setSources] = useState([]); // { id, label, codes, error }
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const scanFiles = async (files) => {
    setError('');
    setSources([]);
    const out = [];
    try {
      const { scanImage } = await import('./utils/zxing');
      for (const f of files) {
        if (isPdf(f)) {
          setBusy(`Reading ${f.name}…`);
          const { renderPages } = await import('../pdfTools/utils/render');
          const bytes = new Uint8Array(await f.arrayBuffer());
          const { PDFDocument } = await import('pdf-lib');
          let pages;
          try {
            pages = (await PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount();
          } catch (e) {
            out.push({ id: `${f.name}-x`, label: f.name, codes: [], error: 'This file could not be read as a PDF' });
            continue;
          }
          const indexes = Array.from({ length: Math.min(pages, MAX_PDF_PAGES) }, (_, i) => i);
          const images = await renderPages(bytes, indexes, { format: 'png', dpi: 200 }, (done, total) => setBusy(`Reading ${f.name}: page ${done} of ${total}…`));
          for (const im of images) {
            // eslint-disable-next-line no-await-in-loop
            const codes = await scanImage(im.blob);
            if (codes.length) out.push({ id: `${f.name}-${im.index}`, label: `${f.name}, page ${im.index + 1}`, codes });
          }
          if (!images.some((im) => out.some((s) => s.id === `${f.name}-${im.index}`))) out.push({ id: `${f.name}-none`, label: f.name, codes: [] });
          if (pages > MAX_PDF_PAGES) out.push({ id: `${f.name}-more`, label: f.name, codes: [], note: `Only the first ${MAX_PDF_PAGES} of ${pages} pages were scanned.` });
        } else {
          setBusy(`Reading ${f.name}…`);
          // eslint-disable-next-line no-await-in-loop
          out.push({ id: f.name + f.size, label: f.name, codes: await scanImage(f) });
        }
      }
    } catch (e) {
      setError(e.message || 'The barcode reader could not start');
    }
    setSources(out);
    setBusy('');
  };

  useEffect(() => {
    const onPaste = (e) => {
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      scanFiles(files.map((f, i) => new File([f], `Pasted image${i ? ` ${i + 1}` : ''}`, { type: f.type })));
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pasteButton = async () => {
    setError('');
    try {
      const files = [];
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith('image/'));
        // eslint-disable-next-line no-await-in-loop
        if (type) files.push(new File([await item.getType(type)], 'Pasted image', { type }));
      }
      if (!files.length) throw new Error('There is no picture on the clipboard. Copy an image or take a screenshot first.');
      scanFiles(files);
    } catch (e) {
      setError(e.name === 'NotAllowedError' ? 'Clipboard access was refused. Press Ctrl+V (⌘V on a Mac) instead.' : e.message);
    }
  };

  const found = sources.reduce((n, s) => n + s.codes.length, 0);

  return (
    <div className="tl-container">
      <h2 className="tl-title">🔎 Barcode &amp; QR Reader</h2>
      <p className="tl-desc">Read QR codes, boarding-pass barcodes (PDF417, Aztec), Data Matrix and ordinary barcodes from a screenshot, photo or PDF. Paste a screenshot with Ctrl+V (⌘V). Nothing leaves your device.</p>
      <div className="tl-panel">
        <div className="tl-row">
          <FileDrop accept="image/*,.pdf,application/pdf" multiple onFiles={scanFiles} hint="Drop images or PDFs here or" />
          <button type="button" className="tl-btn secondary" onClick={pasteButton}>📋 Paste image</button>
        </div>
        {busy && <p className="tl-muted tl-gap" aria-live="polite">{busy}</p>}
        {error && <div className="tl-err tl-gap">⚠ {error}</div>}
        {!busy && sources.length > 0 && <p className="tl-gap" aria-live="polite">{found ? `Found ${found} code${found === 1 ? '' : 's'}.` : 'No codes found.'}</p>}
        {!busy && sources.length > 0 && !found && (
          <p className="tl-muted">Try a sharper or larger picture, or crop it closer to the code in Image Tools. Codes on a screen photographed at an angle are hard to read.</p>
        )}
      </div>
      {sources.filter((s) => s.codes.length || s.error || s.note).map((s) => (
        <div key={s.id} className="tl-panel">
          <strong>{s.label}</strong>
          {s.error && <div className="tl-err">⚠ {s.error}</div>}
          {s.note && <p className="tl-muted">{s.note}</p>}
          {s.codes.map((c, i) => (
            <div key={i} className="br-code">
              <div className="tl-row">
                <span className="tl-muted">{formatName(c.format)}</span>
                <CopyButton text={c.text} label="Copy text" />
              </div>
              <pre className="tl-out">{c.text}</pre>
              <KindDetails code={c} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
