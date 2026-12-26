import React, { useEffect, useMemo, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { saveFile } from '../../utils/files';
import { persistenceStatus } from '../../utils/storage';
import { formatBytes } from '../pdfTools/utils/pages';
import { decryptFile, encryptFile, encryptedName, isEncryptedFile } from '../textEncryption/utils/aes';
import {
  MAX_BACKUP_BYTES, applyRestore, backupFileName, collectBackup, labelFor, lastBackupAt, parseBackup, planRestore,
  readUndo, recordBackup, undoRestore,
} from './utils/backup';

// Survives the reload after a restore, so the result can be shown. sessionStorage is never backed up.
const RESTORED_FLAG = 'backup:restored';

function formatDate(d) {
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function storageOrNull() {
  try {
    localStorage.getItem('x');
    return localStorage;
  } catch (e) {
    return null;
  }
}

function takeRestoredFlag() {
  try {
    const v = JSON.parse(sessionStorage.getItem(RESTORED_FLAG));
    sessionStorage.removeItem(RESTORED_FLAG);
    return v;
  } catch (e) {
    return null;
  }
}

function reloadWith(flag) {
  try {
    sessionStorage.setItem(RESTORED_FLAG, JSON.stringify(flag));
  } catch (e) {
    // the reload still happens; only the confirmation is lost
  }
  window.location.reload();
}

export function BackupRestore() {
  const storage = storageOrNull();
  const [refresh, setRefresh] = useState(0);
  const [afterReload] = useState(takeRestoredFlag);
  const contents = useMemo(() => (storage ? collectBackup(storage) : null), [storage, refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = storage ? lastBackupAt(storage) : null;
  const undo = storage ? readUndo(storage) : null;

  const [kept, setKept] = useState('unsupported');
  useEffect(() => {
    persistenceStatus().then(setKept);
  }, []);

  // Back up
  const [lock, setLock] = useState(false);
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveMsg, setSaveMsg] = useState({});

  // Restore
  const [pending, setPending] = useState(null); // { name, bytes } of an encrypted file waiting for its passphrase
  const [restorePass, setRestorePass] = useState('');
  const [loaded, setLoaded] = useState(null); // { name, backup, rows, chosen: Set }
  const [restoreMsg, setRestoreMsg] = useState({});

  if (!storage) {
    return (
      <div className="tl-container">
        <h2 className="tl-title">💾 Backup &amp; Restore</h2>
        <div className="tl-panel"><div className="tl-err">⚠ This browser is blocking storage, so there is nothing saved to back up and nowhere to restore to.</div></div>
      </div>
    );
  }

  const entries = Object.entries(contents.data);
  const lockReady = !lock || (pass && pass === confirm);

  const backUp = async () => {
    setBusy(true);
    setSaveMsg({});
    try {
      const now = new Date();
      const json = JSON.stringify(collectBackup(storage, now), null, 2);
      const name = backupFileName(now);
      const saved = lock
        ? await saveFile(encryptedName(name), new Blob([await encryptFile(new TextEncoder().encode(json), name, pass)], { type: 'application/octet-stream' }))
        : await saveFile(name, json, 'application/json');
      if (saved.ok) {
        recordBackup(storage, now);
        setSaveMsg({ ok: `Backed up ${entries.length} item${entries.length === 1 ? '' : 's'} to ${saved.name}.` });
        setRefresh((n) => n + 1);
      }
    } catch (e) {
      setSaveMsg({ error: e.message });
    } finally {
      setBusy(false);
    }
  };

  const show = (name, text) => {
    const backup = parseBackup(text);
    const rows = planRestore(backup, storage);
    setLoaded({ name, backup, rows, chosen: new Set(rows.filter((r) => !r.problem && r.status !== 'same').map((r) => r.key)) });
  };

  const pick = async ([f]) => {
    setRestoreMsg({});
    setLoaded(null);
    setPending(null);
    try {
      if (f.size > MAX_BACKUP_BYTES) throw new Error('This file is too large to be a Tool Hangar backup.');
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (isEncryptedFile(bytes)) setPending({ name: f.name, bytes });
      else show(f.name, new TextDecoder().decode(bytes));
    } catch (e) {
      setRestoreMsg({ error: e.message });
    }
  };

  const unlock = async () => {
    setBusy(true);
    setRestoreMsg({});
    try {
      const { bytes } = await decryptFile(pending.bytes, restorePass);
      show(pending.name, new TextDecoder().decode(bytes));
      setPending(null);
      setRestorePass('');
    } catch (e) {
      setRestoreMsg({ error: e.message });
    } finally {
      setBusy(false);
    }
  };

  const toggle = (key) => setLoaded((l) => {
    const chosen = new Set(l.chosen);
    if (chosen.has(key)) chosen.delete(key);
    else chosen.add(key);
    return { ...l, chosen };
  });

  const restore = () => {
    try {
      const written = applyRestore(loaded.backup, [...loaded.chosen], storage);
      reloadWith({ count: written.length, name: loaded.name });
    } catch (e) {
      setRestoreMsg({ error: e.message });
    }
  };

  const replacing = loaded ? loaded.rows.filter((r) => loaded.chosen.has(r.key) && r.status === 'different') : [];

  return (
    <div className="tl-container">
      <h2 className="tl-title">💾 Backup &amp; Restore</h2>
      <p className="tl-desc">Everything you save in Tool Hangar (expenses, due dates, notes, links, mind maps and settings) lives only on this device. Save a backup file now and then, and use it to move to a new computer or recover after a reinstall.</p>

      {afterReload && (
        <div className="tl-panel">
          <div className="tl-ok">✓ Restored {afterReload.count} item{afterReload.count === 1 ? '' : 's'} from {afterReload.name}.</div>
        </div>
      )}

      <div className="tl-panel">
        <h3 className="br-heading">Back up</h3>
        <p className="tl-muted">{last ? `Last backup: ${formatDate(last)}.` : 'You have not saved a backup on this device yet.'}</p>
        {kept === 'not-granted' && (
          <p className="tl-muted">This browser has not promised to keep your data. It may clear it if space runs low or the site goes unused for a while, so a backup matters.</p>
        )}
        {entries.length === 0 ? (
          <p>There is nothing saved yet.</p>
        ) : (
          <>
            <ul className="br-list">
              {entries.map(([k, v]) => <li key={k}>{labelFor(k)} <span className="tl-muted">{formatBytes(v.length)}</span></li>)}
            </ul>
            <label className="tl-check tl-gap"><input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} /> Protect the backup with a passphrase</label>
            {lock && (
              <div className="tl-row tl-gap">
                <label className="tl-check">Passphrase <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" style={{ width: 220 }} /></label>
                <label className="tl-check">Type it again <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" style={{ width: 220 }} aria-invalid={confirm !== '' && confirm !== pass} /></label>
              </div>
            )}
            {lock && confirm !== '' && confirm !== pass && <div className="tl-err tl-gap">⚠ The two passphrases do not match</div>}
            <div className="tl-row tl-gap">
              <button type="button" className="tl-btn" onClick={backUp} disabled={busy || !lockReady}>{busy ? 'Working…' : 'Save backup'}</button>
            </div>
            {lock && <p className="tl-muted tl-gap">Without the passphrase this backup cannot be restored. Store the passphrase somewhere other than the backup.</p>}
          </>
        )}
        {saveMsg.error && <div className="tl-err tl-gap">⚠ {saveMsg.error}</div>}
        {saveMsg.ok && <div className="tl-ok tl-gap">✓ {saveMsg.ok}</div>}
      </div>

      <div className="tl-panel">
        <h3 className="br-heading">Restore</h3>
        <FileDrop accept=".json,.dxenc" onFiles={pick} hint="Drop a Tool Hangar backup (.json or .dxenc) here or" />
        {pending && (
          <form className="tl-row tl-gap" onSubmit={(e) => { e.preventDefault(); if (restorePass) unlock(); }}>
            <span>{pending.name} is protected.</span>
            <label className="tl-check">Passphrase <input type="password" value={restorePass} onChange={(e) => setRestorePass(e.target.value)} autoComplete="current-password" style={{ width: 220 }} /></label>
            <button type="submit" className="tl-btn" disabled={busy || !restorePass}>{busy ? 'Working…' : 'Open'}</button>
          </form>
        )}
        {restoreMsg.error && <div className="tl-err tl-gap">⚠ {restoreMsg.error}</div>}
        {loaded && (
          <>
            <p className="tl-gap">{loaded.name}, made {formatDate(new Date(loaded.backup.exportedAt))}. Choose what to restore:</p>
            <table className="tl-table">
              <thead><tr><th scope="col">Restore</th><th scope="col">What</th><th scope="col">Size</th><th scope="col">On this device</th></tr></thead>
              <tbody>
                {loaded.rows.map((r) => (
                  <tr key={r.key}>
                    <td><input type="checkbox" checked={loaded.chosen.has(r.key)} disabled={!!r.problem} onChange={() => toggle(r.key)} aria-label={`Restore ${r.label}`} /></td>
                    <td>{r.label}{r.problem && <div className="tl-err">⚠ Cannot be restored: {r.problem}</div>}</td>
                    <td>{formatBytes(r.bytes)}</td>
                    <td>{r.status === 'new' ? 'Not on this device' : r.status === 'same' ? 'Same as the backup' : <strong>Will be replaced</strong>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {replacing.length > 0 && (
              <p className="tl-gap">Restoring replaces what is on this device for: {replacing.map((r) => r.label).join(', ')}. You can undo this afterwards.</p>
            )}
            <div className="tl-row tl-gap">
              <button type="button" className="tl-btn" onClick={restore} disabled={loaded.chosen.size === 0}>Restore {loaded.chosen.size} item{loaded.chosen.size === 1 ? '' : 's'}</button>
              <button type="button" className="tl-btn secondary" onClick={() => setLoaded(null)}>Cancel</button>
            </div>
            <p className="tl-muted tl-gap">The app reloads after restoring so every tool picks up the restored data.</p>
          </>
        )}
        {undo && !loaded && (
          <div className="tl-row tl-gap">
            <span>A restore was made on {formatDate(new Date(undo.at))}.</span>
            <button type="button" className="tl-btn secondary" onClick={() => { if (undoRestore(storage)) window.location.reload(); }}>Undo that restore</button>
          </div>
        )}
      </div>
    </div>
  );
}
