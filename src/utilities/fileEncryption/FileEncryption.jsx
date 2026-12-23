import React, { useCallback, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { saveFile } from '../../utils/files';
import { formatBytes } from '../pdfTools/utils/pages';
import {
  FILE_EXTENSION, FILE_MAGIC, MAX_FILE_BYTES, decryptFile, decryptedFallbackName, encryptFile, encryptedName, isEncryptedFile,
} from '../textEncryption/utils/aes';
import { decryptSteps, describePayload, encryptSteps } from '../textEncryption/utils/walkthrough';
import { Walkthrough } from '../../components/Walkthrough';

const describeFile = (bytes) => describePayload(bytes.subarray(FILE_MAGIC.length));

// Nothing here uses useToolState: files and passphrases should not linger after you leave the tool.
export function FileEncryption() {
  const [file, setFile] = useState(null); // { file, bytes, encrypted }
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({});
  const [made, setMade] = useState(null); // the public parts of the last encrypted file, for the walkthrough

  const pick = async ([f]) => {
    setMsg({});
    setMade(null);
    if (f.size > MAX_FILE_BYTES) {
      setFile(null);
      setMsg({ error: `${f.name} is ${formatBytes(f.size)}. Files over 512 MB are not supported, because the whole file is held in memory.` });
      return;
    }
    const bytes = new Uint8Array(await f.arrayBuffer());
    setFile({ file: f, bytes, encrypted: isEncryptedFile(bytes) });
  };

  const encrypting = file && !file.encrypted;
  const mismatch = encrypting && confirm !== '' && confirm !== pass;
  const ready = file && pass && (!encrypting || confirm === pass) && !busy;

  const run = async () => {
    if (!ready) return;
    setBusy(true);
    setMsg({});
    try {
      if (encrypting) {
        const out = await encryptFile(file.bytes, file.file.name, pass);
        const saved = await saveFile(encryptedName(file.file.name), new Blob([out], { type: 'application/octet-stream' }));
        if (saved.ok) setMade(describeFile(out));
        if (saved.ok) setMsg({ ok: `Encrypted ${file.file.name} as ${saved.name}. Keep the passphrase: without it the file cannot be opened.` });
      } else {
        const { name, bytes } = await decryptFile(file.bytes, pass);
        const saved = await saveFile(name || decryptedFallbackName(file.file.name), new Blob([bytes]));
        setMsg({ opened: true, ...(saved.ok ? { ok: `Decrypted ${saved.name} (${formatBytes(bytes.length)}).` } : {}) });
      }
    } catch (e) {
      setMsg({ error: e.message });
    } finally {
      setBusy(false);
    }
  };

  const clear = () => {
    setFile(null);
    setPass('');
    setConfirm('');
    setMsg({});
    setMade(null);
  };

  const decrypting = Boolean(file?.encrypted);
  // Built from the encrypted file only: the passphrase and the file's content are never part of the steps.
  const walk = useCallback(() => {
    if (!decrypting) return encryptSteps(made, true);
    const outcome = msg.opened ? 'ok' : /^Wrong passphrase/.test(msg.error || '') ? 'failed' : undefined;
    return decryptSteps(describeFile(file.bytes), outcome, true);
  }, [decrypting, file, made, msg]);

  return (
    <div className="tl-container">
      <h2 className="tl-title">🗝️ File Encryption</h2>
      <p className="tl-desc">Lock any file with a passphrase before you email it or copy it to a USB stick, and unlock it again here. Files never leave your device.</p>
      <div className="tl-panel">
        <FileDrop onFiles={pick} hint={`Drop a file to encrypt, or a ${FILE_EXTENSION} file to decrypt, or`} />
        {file && (
          <div className="tl-row tl-gap">
            <strong>{file.encrypted ? '🔓 Decrypt' : '🔒 Encrypt'}</strong>
            <span>{file.file.name}</span>
            <span className="tl-muted">{formatBytes(file.file.size)}</span>
            <button type="button" className="tl-btn secondary" onClick={clear} aria-label={`Remove ${file.file.name}`}>✕</button>
          </div>
        )}
        {file && (
          <form className="tl-gap" onSubmit={(e) => { e.preventDefault(); run(); }}>
            <div className="tl-row">
              <label className="tl-check">Passphrase
                <input type={show ? 'text' : 'password'} value={pass} onChange={(e) => { setPass(e.target.value); setMsg({}); }} autoComplete="new-password" style={{ width: 240 }} />
              </label>
              {encrypting && (
                <label className="tl-check">Type it again
                  <input type={show ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" style={{ width: 240 }} aria-invalid={mismatch} />
                </label>
              )}
              <label className="tl-check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show</label>
              <button type="submit" className="tl-btn" disabled={!ready}>{busy ? 'Working…' : encrypting ? 'Encrypt and save' : 'Decrypt and save'}</button>
            </div>
            {mismatch && <div className="tl-err tl-gap">⚠ The two passphrases do not match</div>}
          </form>
        )}
        {msg.error && <div className="tl-err tl-gap">⚠ {msg.error}</div>}
        {msg.ok && <div className="tl-ok tl-gap">✓ {msg.ok}</div>}
        <p className="tl-muted tl-gap">There is no way to recover a file if you forget the passphrase. Use a long, unique passphrase and share it separately from the file.</p>
      </div>
      <Walkthrough
        build={walk}
        note={decrypting ? 'using the locked file above' : 'using the file you just locked'}
        empty={`Encrypt a file, or drop a ${FILE_EXTENSION} file, and the steps will follow it.`}
      />
    </div>
  );
}
