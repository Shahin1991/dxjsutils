import React, { useCallback, useMemo } from 'react';
import { CopyButton } from '../../components/CopyButton';
import { useToolState } from '../../utils/toolState';
import { ClearableTextarea } from '../../components/ClearableTextarea';
import { decode, encode } from './utils/base64';
import { base64Steps } from './utils/walkthrough';
import { Walkthrough } from '../../components/Walkthrough';

export function Base64Tool() {
  const [mode, setMode] = useToolState('mode', 'encode');
  const [input, setInput] = useToolState('input', 'Hello, world! مرحبا');

  const result = useMemo(() => {
    if (!input) return { out: '' };
    try {
      return { out: mode === 'encode' ? encode(input) : decode(input) };
    } catch (e) {
      return { error: e.message === 'The encoded data was not valid for encoding utf-8' ? 'Decoded bytes are not valid UTF-8 text' : e.message };
    }
  }, [input, mode]);

  const walk = useCallback(() => base64Steps(mode, input), [mode, input]);
  return (
    <div className="b64-container">
      <h2 className="b64-title">🔐 Base64 Tool</h2>
      <div className="b64-panel">
        <div className="b64-row">
          <button type="button" className={`b64-btn ${mode === 'encode' ? '' : 'secondary'}`} onClick={() => setMode('encode')}>Encode</button>
          <button type="button" className={`b64-btn ${mode === 'decode' ? '' : 'secondary'}`} onClick={() => setMode('decode')}>Decode</button>
          <button type="button" className="b64-btn secondary" onClick={() => { if (result.out !== undefined && !result.error) { setInput(result.out); setMode(mode === 'encode' ? 'decode' : 'encode'); } }}>⇅ Swap</button>
        </div>
        <label className="b64-label" htmlFor="b64-in">Input</label>
        <ClearableTextarea id="b64-in" className="b64-textarea" value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} />
        <div className="b64-label b64-gap">Output</div>
        {result.error ? <div className="b64-err">⚠ {result.error}</div> : <pre className="b64-out">{result.out}</pre>}
        <CopyButton text={result.out} label="Copy output" className="b64-btn b64-gap" />
      </div>
      <Walkthrough build={walk} />
    </div>
  );
}
