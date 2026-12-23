import React, { useCallback, useMemo } from 'react';
import { useToolState } from '../../utils/toolState';
import { CopyButton } from '../../components/CopyButton';
import { calc } from './utils/cidr';
import { cidrSteps } from './utils/walkthrough';
import { Walkthrough } from '../../components/Walkthrough';

// Lets a dotted value wrap between octets rather than mid-number.
const breakAtDots = (v) => String(v).split('.').map((part, i) => <React.Fragment key={i}>{i > 0 && <>.<wbr /></>}{part}</React.Fragment>);

export function CidrCalculator() {
  const [input, setInput] = useToolState('input', '10.0.0.0/24');
  const result = useMemo(() => {
    try {
      return { data: calc(input) };
    } catch (e) {
      return { error: e.message };
    }
  }, [input]);

  const walk = useCallback(() => cidrSteps(input), [input]);
  return (
    <div className="ci-container">
      <h2 className="ci-title">🌐 IP / CIDR Calculator</h2>
      <div className="ci-panel">
        <input className="ci-input ci-wide" aria-label="IP address and prefix" value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} placeholder="10.0.0.0/24" />
        {result.error && <div className="ci-err ci-gap">⚠ {result.error}</div>}
      </div>
      {result.data && (
        <div className="ci-panel ci-grid">
          {Object.entries(result.data).map(([k, v]) => <div key={k} className="ci-stat"><b>{k}</b><code>{breakAtDots(v)}</code><CopyButton text={String(v)} label="" title={`Copy ${k}`} /></div>)}
        </div>
      )}
      <Walkthrough build={walk} />
    </div>
  );
}
