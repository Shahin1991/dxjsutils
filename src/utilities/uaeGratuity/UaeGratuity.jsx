import React, { useCallback } from 'react';
import { format } from 'date-fns';
import { CopyButton } from '../../components/CopyButton';
import { useToolState } from '../../utils/toolState';
import { DAY_BASES, calculateGratuity, formatAed } from './utils/gratuity';
import { gratuitySteps } from './utils/walkthrough';
import { Walkthrough } from '../../components/Walkthrough';

const show = (d) => format(d, 'd MMM yyyy');
const num = (n, digits = 2) => n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: digits });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function Field({ id, label, hint, children }) {
  return (
    <div className="ug-field">
      <label className="tl-label" htmlFor={id}>{label}</label>
      {children}
      {hint && <span className="ug-hint">{hint}</span>}
    </div>
  );
}

export function UaeGratuity() {
  // Salary details stay in memory only; nothing is saved to the device.
  const [start, setStart] = useToolState('start', '2019-03-01');
  const [lastDay, setLastDay] = useToolState('lastDay', () => format(new Date(), 'yyyy-MM-dd'));
  const [basic, setBasic] = useToolState('basic', '10000');
  const [total, setTotal] = useToolState('total', '');
  const [unpaid, setUnpaid] = useToolState('unpaid', '');
  const [dayBasis, setDayBasis] = useToolState('dayBasis', 'month30');

  const r = calculateGratuity({ start, lastDay, basic, total, unpaidDays: unpaid, dayBasis });

  const walk = useCallback(() => gratuitySteps({ start, lastDay, basic, total, unpaidDays: unpaid, dayBasis }), [start, lastDay, basic, total, unpaid, dayBasis]);
  return (
    <div className="tl-container">
      <h2 className="tl-title">🏁 UAE Gratuity Calculator</h2>
      <p className="tl-desc">Estimate the end-of-service gratuity for a full-time foreign employee in the UAE private sector, year by year.</p>

      <div className="tl-panel">
        <div className="ug-inputs">
          <Field id="ug-start" label="First day of work">
            <input id="ug-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field id="ug-end" label="Last working day">
            <input id="ug-end" type="date" value={lastDay} onChange={(e) => setLastDay(e.target.value)} />
          </Field>
          <Field id="ug-basic" label="Monthly basic salary (AED)" hint="The last basic salary, without allowances">
            <input id="ug-basic" inputMode="decimal" value={basic} onChange={(e) => setBasic(e.target.value)} />
          </Field>
          <Field id="ug-total" label="Total monthly pay (AED, optional)" hint="Basic plus allowances; only sets the two-year limit">
            <input id="ug-total" inputMode="decimal" value={total} placeholder={basic} onChange={(e) => setTotal(e.target.value)} />
          </Field>
          <Field id="ug-unpaid" label="Days of unpaid absence" hint="Not counted as service">
            <input id="ug-unpaid" inputMode="numeric" value={unpaid} placeholder="0" onChange={(e) => setUnpaid(e.target.value)} />
          </Field>
          <Field id="ug-basis" label="One day's pay" hint="The law does not say; ÷ 30 is the common practice">
            <select id="ug-basis" value={dayBasis} onChange={(e) => setDayBasis(e.target.value)}>
              {Object.entries(DAY_BASES).map(([k, b]) => <option key={k} value={k}>{b.label}</option>)}
            </select>
          </Field>
        </div>
      </div>

      {r.error && <div className="tl-panel"><p className="tl-err" role="alert">⚠ {r.error}</p></div>}

      {!r.error && (
        <div className="tl-panel" aria-live="polite">
          <div className="tl-grid">
            <div className="tl-stat ug-total"><b>Estimated gratuity</b><span id="ug-amount">{formatAed(r.amount)}</span></div>
            <div className="tl-stat"><b>Service counted</b><span>{plural(r.fullYears, 'year')}{r.extraDays ? `, ${plural(r.extraDays, 'day')}` : ''}</span></div>
            <div className="tl-stat"><b>Days of pay</b><span>{num(r.payDays)}</span></div>
            <div className="tl-stat"><b>One day&#39;s pay</b><span>{formatAed(Math.round(r.dayPay * 100))}</span></div>
          </div>
          <div className="tl-row tl-gap">
            <CopyButton text={formatAed(r.amount)} label="Copy amount" />
            {r.unpaid > 0 && <span className="tl-muted">{plural(r.unpaid, 'unpaid day')} left out of {plural(r.servedDays, 'day')} worked.</span>}
          </div>
          {!r.eligible && (
            <p className="tl-gap">No gratuity is due: it needs at least one year of continuous service, and {plural(r.countedDays, 'day')} count here.</p>
          )}
          {r.capped && (
            <p className="tl-gap">
              The years add up to {formatAed(r.uncapped)}, which is more than two years&#39; pay ({formatAed(r.cap)}), so the gratuity is limited to that.
              {!String(total).trim() && ' Enter your total monthly pay, with allowances, if the limit should be higher.'}
            </p>
          )}
          {r.eligible && (
            <div className="ug-table-wrap tl-gap">
              <table className="tl-table ug-table">
                <thead>
                  <tr><th>Year</th><th>From</th><th>To</th><th>Counted</th><th>Days per year</th><th>Days of pay</th><th>Amount</th></tr>
                </thead>
                <tbody>
                  {r.years.map((y) => (
                    <tr key={y.n}>
                      <td>{y.n}</td>
                      <td>{show(y.from)}</td>
                      <td>{show(y.to)}</td>
                      <td>{y.full ? 'Full year' : `${plural(y.days, 'day')} (${num(y.share * 100, 1)}%)`}</td>
                      <td>{y.rate}</td>
                      <td>{num(y.payDays)}</td>
                      <td>{formatAed(y.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><th colSpan={5}>Total{r.capped ? ' before the two-year limit' : ''}</th><th>{num(r.payDays)}</th><th>{formatAed(r.uncapped)}</th></tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

<Walkthrough build={walk} />
      <div className="tl-panel ug-notes">
        <strong>Not legal advice</strong>
        <p>An estimate under Article 51 of Federal Decree-Law No. 33 of 2021: 21 days&#39; basic salary for each of the first five years, 30 days for each year after that, part years paid in proportion once the first year is complete, unpaid absence left out, and no more than two years&#39; pay in total. Check the figure with your employer, MOHRE or a lawyer.</p>
        <ul>
          <li>UAE nationals receive end-of-service benefits under the pensions and social security law instead.</li>
          <li>Part-time and other work patterns, alternative savings schemes approved by the Cabinet, and the DIFC and ADGM free zones (which have their own employment laws) follow different rules.</li>
          <li>Service under an old open-ended contract from before February 2022 may be calculated under the previous law, Federal Law No. 8 of 1980.</li>
          <li>Your employer may deduct amounts you owe them by law or court ruling, and must pay within 14 days of the contract ending.</li>
        </ul>
      </div>
    </div>
  );
}
