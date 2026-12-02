import React from 'react';
import { useToolState } from '../../utils/toolState';
import { MEASURES, UNIT_NAMES, compareOffers } from './utils/unitPrice';

const DEFAULT_UNIT = { weight: 'g', volume: 'ml', count: 'each' };
const blank = (unit) => ({ price: '', size: '', unit, packs: '1', percentOff: '', bogo: false });
const money = (n) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const percent = (n) => `${Math.round(n)}%`;

export function UnitPrice() {
  // Prices stay in memory only; nothing is saved or sent.
  const [measure, setMeasure] = useToolState('measure', 'weight');
  const [offers, setOffers] = useToolState('offers', () => [blank('g'), blank('g')]);
  const { perLabel, rows } = compareOffers(measure, offers);

  const change = (i, patch) => setOffers((list) => list.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const pick = (id) => {
    setMeasure(id);
    setOffers((list) => list.map((o) => ({ ...o, unit: DEFAULT_UNIT[id] })));
  };

  return (
    <div className="tl-container">
      <h2 className="tl-title">🛒 Unit Price Comparer</h2>
      <p className="tl-desc">Which pack is really cheaper? Enter each price and size to compare them {perLabel}. Use the same currency for every price.</p>

      <div className="tl-row fc-tabs" role="tablist" aria-label="What you are comparing">
        {Object.entries(MEASURES).map(([id, m]) => (
          <button key={id} type="button" role="tab" aria-selected={id === measure} className={`tl-btn ${id === measure ? '' : 'secondary'}`} onClick={() => pick(id)}>
            {m.label}
          </button>
        ))}
      </div>

      {offers.map((o, i) => {
        const r = rows[i];
        return (
          <div key={i} className={`tl-panel up-row${r.cheapest ? ' up-best' : ''}`}>
            <div className="up-fields">
              <div>
                <label className="tl-label" htmlFor={`up-name-${i}`}>Name (optional)</label>
                <input id={`up-name-${i}`} data-field="name" value={o.name || ''} placeholder={`Offer ${i + 1}`} onChange={(e) => change(i, { name: e.target.value })} />
              </div>
              <div>
                <label className="tl-label" htmlFor={`up-price-${i}`}>Price</label>
                <input id={`up-price-${i}`} data-field="price" inputMode="decimal" value={o.price} onChange={(e) => change(i, { price: e.target.value })} />
              </div>
              <div>
                <label className="tl-label" htmlFor={`up-size-${i}`}>Size of one pack</label>
                <input id={`up-size-${i}`} data-field="size" inputMode="decimal" value={o.size} onChange={(e) => change(i, { size: e.target.value })} />
              </div>
              <div>
                <label className="tl-label" htmlFor={`up-unit-${i}`}>Unit</label>
                <select id={`up-unit-${i}`} data-field="unit" value={o.unit} onChange={(e) => change(i, { unit: e.target.value })}>
                  {Object.keys(MEASURES[measure].units).map((u) => <option key={u} value={u}>{UNIT_NAMES[u]}</option>)}
                </select>
              </div>
              <div>
                <label className="tl-label" htmlFor={`up-packs-${i}`}>Packs for that price</label>
                <input id={`up-packs-${i}`} data-field="packs" inputMode="numeric" value={o.packs} onChange={(e) => change(i, { packs: e.target.value })} />
              </div>
              <div>
                <label className="tl-label" htmlFor={`up-off-${i}`}>% off</label>
                <input id={`up-off-${i}`} data-field="percentOff" inputMode="decimal" value={o.percentOff} placeholder="0" onChange={(e) => change(i, { percentOff: e.target.value })} />
              </div>
              <label className="up-check">
                <input type="checkbox" data-field="bogo" checked={o.bogo} onChange={(e) => change(i, { bogo: e.target.checked })} /> Buy one, get one free
              </label>
            </div>

            <div className="up-result" aria-live="polite">
              {r.error && <p className="tl-err" role="alert">⚠ {r.error}</p>}
              {r.unitPrice !== undefined && (
                <>
                  <span className="up-price">{money(r.unitPrice)} <small>{perLabel}</small></span>
                  {r.cheapest ? (
                    <strong className="up-tag">Cheapest{r.cheaperThanNextBy ? `, ${percent(r.cheaperThanNextBy)} cheaper than the next` : ''}</strong>
                  ) : (
                    <span className="tl-muted">{percent(r.dearerBy)} more than the cheapest</span>
                  )}
                </>
              )}
              {offers.length > 2 && (
                <button type="button" className="tl-btn secondary" aria-label={`Remove offer ${i + 1}`} onClick={() => setOffers((list) => list.filter((_, j) => j !== i))}>Remove</button>
              )}
            </div>
          </div>
        );
      })}

      <div className="tl-row tl-gap">
        <button type="button" className="tl-btn" onClick={() => setOffers((list) => [...list, blank(DEFAULT_UNIT[measure])])}>+ Add another offer</button>
        <button type="button" className="tl-btn secondary" onClick={() => setOffers([blank(DEFAULT_UNIT[measure]), blank(DEFAULT_UNIT[measure])])}>Clear all</button>
      </div>
      <p className="tl-muted">“3 for 10”: enter 10 as the price and 3 as the packs. Prices are compared exactly but shown to 3 decimals, so offers that look the same are both called cheapest.</p>
    </div>
  );
}
