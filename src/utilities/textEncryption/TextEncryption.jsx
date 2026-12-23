import React, { useCallback, useState } from 'react';
import { CopyButton } from '../../components/CopyButton';
import { ClearableTextarea } from '../../components/ClearableTextarea';
import { Walkthrough } from '../../components/Walkthrough';
import { decryptText, encryptText, fromB64 } from './utils/aes';
import { decryptSteps, describePayload, encryptSteps } from './utils/walkthrough';

// Nothing here uses useToolState: plaintext and passphrases should not linger after you leave the tool.
export function TextEncryption() {
  const [mode, setMode] = useState('encrypt');
  const [input, setInput] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState({});

  const run = async () => {
    setBusy(true);
    setResult({});
    try {
      setResult({ out: mode === 'encrypt' ? await encryptText(input, pass) : await decryptText(input, pass) });
    } catch (e) {
      setResult({ error: e.message });
    } finally {
      setBusy(false);
    }
  };

  const changeMode = (m) => {
    setMode(m);
    setResult({});
  };

  // A result belongs to the text and passphrase that made it, so it goes when either changes.
  const edit = (set) => (e) => {
    set(e.target.value);
    setResult({});
  };

  // Built from the encrypted text only: the passphrase and the plain text are never part of the steps.
  const walk = useCallback(() => {
    if (mode === 'encrypt') return result.out ? encryptSteps(describePayload(fromB64(result.out))) : null;
    const outcome = result.out !== undefined ? 'ok' : /^Wrong passphrase/.test(result.error || '') ? 'failed' : undefined;
    return decryptSteps(describePayload(fromB64(input.trim())), outcome);
  }, [mode, input, result]);

  return (
    <div className="tl-container">
      <h2 className="tl-title">🛡️ Text Encryption</h2>
      <p className="tl-desc">Encrypt a note with a passphrase (AES-256-GCM) and decrypt it later. Everything happens on your device.</p>
      <div className="tl-panel">
        <div className="tl-row">
          {[['encrypt', '🔒 Encrypt'], ['decrypt', '🔓 Decrypt']].map(([id, label]) => (
            <button key={id} type="button" className={`tl-btn ${mode === id ? '' : 'secondary'}`} onClick={() => changeMode(id)}>{label}</button>
          ))}
        </div>
        <label className="tl-label" htmlFor="enc-in">{mode === 'encrypt' ? 'Text to encrypt' : 'Encrypted text (Base64)'}</label>
        <ClearableTextarea id="enc-in" className="tl-textarea" value={input} onChange={edit(setInput)} spellCheck={false}
          placeholder={mode === 'encrypt' ? 'Type the secret note…' : 'Paste text that was encrypted with this tool'} />
        <div className="tl-row tl-gap">
          <label className="tl-check">Passphrase
            <input type={show ? 'text' : 'password'} value={pass} onChange={edit(setPass)} autoComplete="new-password" style={{ width: 260 }}
              onKeyDown={(e) => { if (e.key === 'Enter' && input && pass) run(); }} />
          </label>
          <label className="tl-check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show</label>
          <button type="button" className="tl-btn" onClick={run} disabled={busy || !input || !pass}>{busy ? 'Working…' : mode === 'encrypt' ? 'Encrypt' : 'Decrypt'}</button>
        </div>
        {result.error && <div className="tl-err">⚠ {result.error}</div>}
        {result.out !== undefined && (
          <>
            <div className="tl-label tl-gap">{mode === 'encrypt' ? 'Encrypted (safe to paste anywhere)' : 'Decrypted text'}</div>
            <pre className="tl-out">{result.out}</pre>
            <div className="tl-gap"><CopyButton text={result.out} label="Copy" /></div>
          </>
        )}
        <p className="tl-muted tl-gap">There is no way to recover the text if you forget the passphrase. Use a long, unique passphrase and share it separately from the encrypted text.</p>
      </div>
      <Walkthrough
        build={walk}
        note={mode === 'encrypt' ? 'using your encrypted result' : 'using the encrypted text above'}
        empty={mode === 'encrypt' ? 'Encrypt something first. The steps then follow what was made from it.' : 'Paste text that was encrypted with this tool and the steps will appear here.'}
      />
    </div>
  );
}
