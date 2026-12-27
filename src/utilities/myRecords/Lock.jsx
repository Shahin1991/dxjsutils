import React, { useEffect, useRef, useState } from 'react';

const MIN_LENGTH = 8;

export function UnlockPanel({ onUnlock }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onUnlock(text);
    } catch (err) {
      setError(/^Wrong passphrase/.test(err.message) ? 'That passphrase is not right. Check capitals and try again.' : err.message);
      setBusy(false);
      inputRef.current?.select();
    }
  };

  return (
    <form className="tl-panel" onSubmit={submit}>
      <h3 className="em-heading">Your records are locked</h3>
      <p className="tl-muted">Enter your passphrase to open them. Reminders in Due Dates keep working while they are locked.</p>
      <label className="tl-label" htmlFor="mr-pass">Passphrase</label>
      <div className="em-inline-add">
        <input id="mr-pass" ref={inputRef} type="password" autoComplete="current-password" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="tl-btn" disabled={!text || busy}>{busy ? 'Opening…' : 'Unlock'}</button>
      </div>
      {error && <p className="tl-err em-error" role="alert">{error}</p>}
    </form>
  );
}

export function LockSettings({ locked, onSet, onRemove }) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [sure, setSure] = useState(false);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    if (first.length < MIN_LENGTH) setError(`Use at least ${MIN_LENGTH} characters. Four or more random words work well.`);
    else if (first !== second) setError('The two passphrases are different.');
    else if (!sure) setError('Tick the box to confirm you have kept the passphrase somewhere safe.');
    else {
      setError('');
      setFirst('');
      setSecond('');
      setSure(false);
      onSet(first);
    }
  };

  return (
    <>
      <form className="tl-panel" onSubmit={submit} noValidate>
        <h3 className="em-heading">{locked ? 'Change the passphrase' : 'Lock my records with a passphrase'}</h3>
        <p className="tl-muted">
          {locked
            ? 'Your records are encrypted on this device. They lock again when you leave this tool or after 10 minutes without use.'
            : 'Without a lock, anyone who can use this browser profile can read your records. With one, they are encrypted and only the passphrase opens them.'}
        </p>
        <p className="tl-muted">So reminders still work, the name of each record and its reminder dates stay readable. Numbers and other details do not. Avoid putting a number in a record's name.</p>
        <div className="em-form">
          <div>
            <label className="tl-label" htmlFor="mr-pass-1">{locked ? 'New passphrase' : 'Passphrase'}</label>
            <input id="mr-pass-1" type="password" autoComplete="new-password" value={first} onChange={(e) => setFirst(e.target.value)} />
          </div>
          <div>
            <label className="tl-label" htmlFor="mr-pass-2">Type it again</label>
            <input id="mr-pass-2" type="password" autoComplete="new-password" value={second} onChange={(e) => setSecond(e.target.value)} />
          </div>
        </div>
        <p className="tl-warn">If you forget the passphrase, your records can't be recovered. There is no reset.</p>
        <label className="tl-check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I have kept the passphrase somewhere safe</label>
        {error && <p className="tl-err em-error" role="alert">{error}</p>}
        <div className="tl-row tl-gap">
          <button type="submit" className="tl-btn">{locked ? 'Change passphrase' : 'Turn on the lock'}</button>
        </div>
      </form>
      {locked && (
        <div className="tl-panel">
          <h3 className="em-heading">Turn off the lock</h3>
          <p className="tl-muted">Your records go back to being stored without encryption on this device.</p>
          {removing ? (
            <div className="tl-row">
              <button type="button" className="tl-btn em-danger" onClick={onRemove}>Yes, store them unencrypted</button>
              <button type="button" className="tl-btn secondary" onClick={() => setRemoving(false)}>Keep the lock</button>
            </div>
          ) : (
            <button type="button" className="tl-btn secondary" onClick={() => setRemoving(true)}>Turn off the lock</button>
          )}
        </div>
      )}
    </>
  );
}
