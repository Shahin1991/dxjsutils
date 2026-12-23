import React, { useCallback, useMemo, useState } from 'react';
import { FileDrop } from '../../components/FileDrop';
import { Walkthrough } from '../../components/Walkthrough';
import { Field, Segmented } from './EntryForm';
import { InlineError, formatDate } from './shared';
import {
  csvRows, findHeaderRow, guessCategory, guessDateOrder, guessMapping, guessSpendingSign, importRows, learnedCategories, mappingFromNames, mappingToNames,
  markDuplicates, matchProfile, readStatement, statementTable,
} from './utils/bankImport';
import { followable, statementSteps } from './utils/importWalkthrough';
import { CATEGORIES } from './utils/ledger';
import { CURRENCIES, formatMoney } from './utils/money';
import { loadProfiles, saveProfile } from './utils/store';

const ACCEPT = '.csv,.tsv,.txt,.xlsx,.xls,.xlsm,.ods';
const SHOWN = 200;

const sample = (table, i) => {
  const v = table.rows.map((r) => r[i]).find((x) => x != null && String(x).trim() !== '');
  if (v == null) return '';
  const text = v instanceof Date ? v.toLocaleDateString() : String(v);
  return ` (e.g. ${text.length > 24 ? `${text.slice(0, 23)}…` : text})`;
};

function ColumnSelect({ id, label, table, value, onChange, optional }) {
  return (
    <Field id={id} label={label}>
      <select id={id} value={value} onChange={(e) => onChange(Number(e.target.value))}>
        <option value={-1}>{optional || 'Pick a column'}</option>
        {table.headers.map((h, i) => <option key={h} value={i}>{h}{sample(table, i)}</option>)}
      </select>
    </Field>
  );
}

// Rendered only while the walkthrough is open, because a statement can have thousands of rows.
function FollowRow({ table, line, onChange }) {
  const options = useMemo(() => followable(table), [table]);
  return (
    <div className="walk-follow">
      <label htmlFor="imp-follow">Row to follow</label>
      <select id="imp-follow" value={line} onChange={(e) => onChange(Number(e.target.value))}>
        {options.map(([n, text]) => <option key={n} value={n}>{text}</option>)}
      </select>
    </div>
  );
}

export function StatementImport({ state, onImport, onCancel }) {
  const [file, setFile] = useState(null); // { name, aoa, wb?, sheet?, utils? }
  const [headerRow, setHeaderRow] = useState(-1);
  const [map, setMap] = useState(null);
  const [opts, setOpts] = useState({ dateOrder: 'dmy', spending: 'negative', currency: state.currency });
  const [bank, setBank] = useState('');
  const [matched, setMatched] = useState('');
  const [choices, setChoices] = useState({}); // line -> { include, category }
  const [shown, setShown] = useState(SHOWN);
  const [follow, setFollow] = useState(null); // the row the walkthrough follows, or null for the first expense
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const table = useMemo(() => (file ? statementTable(file.aoa, headerRow) : null), [file, headerRow]);

  // A new file, sheet or headings row: use saved settings for this bank if the headings match, else guess.
  const setup = (next, row = findHeaderRow(next.aoa)) => {
    const t = statementTable(next.aoa, row);
    const found = matchProfile(loadProfiles(), t.headers);
    const m = found ? mappingFromNames(found.profile.columns, t.headers) : guessMapping(t);
    setFile(next);
    setHeaderRow(row);
    setMap(m);
    setOpts({
      dateOrder: found?.profile.dateOrder || guessDateOrder(t, m),
      spending: found?.profile.spending || guessSpendingSign(t, m),
      currency: CURRENCIES.includes(found?.profile.currency) ? found.profile.currency : state.currency,
    });
    setBank(found?.name || '');
    setMatched(found?.name || '');
    setChoices({});
    setFollow(null);
    setShown(SHOWN);
  };

  const sheetRows = (utils, wb, sheet) => utils.sheet_to_json(wb.Sheets[sheet], { header: 1, raw: true, defval: null, blankrows: false });

  const open = async ([f]) => {
    setError('');
    setBusy(true);
    try {
      if (/\.(csv|tsv|txt)$/i.test(f.name)) {
        setup({ name: f.name, aoa: csvRows(await f.text()) });
      } else {
        // SheetJS is large, so it loads only when a spreadsheet is opened.
        const [{ utils }, { readWorkbook }] = await Promise.all([import('xlsx'), import('../spreadsheetViewer/utils/sheet')]);
        const wb = readWorkbook(new Uint8Array(await f.arrayBuffer()));
        const sheet = wb.SheetNames[0];
        setup({ name: f.name, aoa: sheetRows(utils, wb, sheet), wb, sheet, utils });
      }
    } catch (e) {
      setFile(null);
      setError(`${f.name}: ${e.message}`);
    }
    setBusy(false);
  };

  const parsed = useMemo(() => (table && map ? readStatement(table, map, opts) : null), [table, map, opts]);
  const learned = useMemo(() => learnedCategories(state.entries), [state.entries]);
  const rows = useMemo(
    () => (parsed?.rows ? markDuplicates(parsed.rows, state.entries).map((r) => ({ ...r, category: guessCategory(r.description, learned) })) : []),
    [parsed, state.entries, learned]
  );
  const included = (r) => choices[r.line]?.include ?? !r.duplicate;
  const categoryOf = (r) => choices[r.line]?.category || r.category;
  const picked = rows.filter(included);
  const duplicates = rows.filter((r) => r.duplicate).length;
  const totals = {};
  picked.forEach((r) => {
    totals[r.currency] = (totals[r.currency] || 0) + r.amount;
  });
  const choose = (line, patch) => setChoices((c) => ({ ...c, [line]: { ...c[line], ...patch } }));
  const setAll = (include) => setChoices((c) => Object.fromEntries(rows.map((r) => [r.line, { ...c[r.line], include }])));

  const split = map && (map.debit >= 0 || (map.amount < 0 && map.credit >= 0));
  const setLayout = (layout) => setMap((m) => (layout === 'split'
    ? { ...m, debit: m.amount, credit: -1, amount: -1 }
    : { ...m, amount: m.debit >= 0 ? m.debit : m.credit, debit: -1, credit: -1 }));

  const line = follow ?? rows[0]?.line ?? table?.first;
  const walk = useCallback(
    () => statementSteps({ table, headerRow, map, opts, parsed, rows, learned, line, matched, choice: choices[line] }),
    [table, headerRow, map, opts, parsed, rows, learned, line, matched, choices]
  );

  const submit = () => {
    setError('');
    const res = importRows(state, picked.map((r) => ({ ...r, category: categoryOf(r) })));
    if (res.error) {
      setError(res.error);
      return;
    }
    const name = bank.trim();
    if (name) saveProfile(name, { columns: mappingToNames(map, table.headers), dateOrder: opts.dateOrder, spending: opts.spending, currency: opts.currency });
    onImport(res.state, res.count, file.name);
  };

  return (
    <div className="em-import">
      <div className="tl-panel">
        <div className="em-head-row">
          <h3 className="em-heading">Import a bank or card statement</h3>
          <button type="button" className="tl-btn secondary em-btn-sm" onClick={onCancel}>Cancel</button>
        </div>
        <p className="tl-muted">Download a statement from your bank's website or app as CSV or Excel. It is read on this device only. Money you spent becomes expenses; money coming in is left out.</p>
        <FileDrop accept={ACCEPT} onFiles={open} hint="Drop a CSV or Excel statement here or" />
        {busy && <p className="tl-muted" aria-live="polite">Reading the statement…</p>}
        <InlineError>{error && !table ? error : ''}</InlineError>
      </div>

      {table && map && (
        <div className="tl-panel">
          <h3 className="em-heading">Check the columns in {file.name}</h3>
          {matched && <p className="tl-muted em-small">Using your saved settings for {matched}.</p>}
          <div className="em-form tl-gap">
            {file.wb && file.wb.SheetNames.length > 1 && (
              <Field id="imp-sheet" label="Sheet">
                <select id="imp-sheet" value={file.sheet} onChange={(e) => setup({ ...file, sheet: e.target.value, aoa: sheetRows(file.utils, file.wb, e.target.value) })}>
                  {file.wb.SheetNames.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </Field>
            )}
            <Field id="imp-head" label="Column headings are on row (0 if none)">
              <input id="imp-head" type="number" min={0} max={file.aoa.length} value={headerRow + 1} onChange={(e) => setup(file, Math.max(-1, Math.min(file.aoa.length - 1, Number(e.target.value) - 1)))} />
            </Field>
            <ColumnSelect id="imp-date" label="Date" table={table} value={map.date} onChange={(v) => setMap({ ...map, date: v })} />
            <ColumnSelect id="imp-desc" label="Description" table={table} value={map.description} onChange={(v) => setMap({ ...map, description: v })} optional="None" />
            <Segmented legend="Amounts are in" name="imp-layout" value={split ? 'split' : 'one'} options={[['one', 'One column'], ['split', 'Separate money out and money in columns']]} onChange={setLayout} />
            {split ? (
              <>
                <ColumnSelect id="imp-debit" label="Money out" table={table} value={map.debit} onChange={(v) => setMap({ ...map, debit: v })} />
                <ColumnSelect id="imp-credit" label="Money in" table={table} value={map.credit} onChange={(v) => setMap({ ...map, credit: v })} optional="None" />
              </>
            ) : (
              <>
                <ColumnSelect id="imp-amount" label="Amount" table={table} value={map.amount} onChange={(v) => setMap({ ...map, amount: v })} />
                <Segmented legend="Money you spent shows as" name="imp-sign" value={opts.spending} options={[['negative', 'Minus amounts (−45.00)'], ['positive', 'Plus amounts (45.00)']]} onChange={(v) => setOpts({ ...opts, spending: v })} />
              </>
            )}
            <Segmented legend="Dates are written" name="imp-dates" value={opts.dateOrder} options={[['dmy', 'Day first (31/12/2026)'], ['mdy', 'Month first (12/31/2026)']]} onChange={(v) => setOpts({ ...opts, dateOrder: v })} />
            <ColumnSelect id="imp-cur" label="Currency column" table={table} value={map.currency} onChange={(v) => setMap({ ...map, currency: v })} optional={`None: everything is in ${opts.currency}`} />
            <Field id="imp-acct" label={map.currency >= 0 ? 'Currency for rows without one' : 'Statement currency'}>
              <select id="imp-acct" value={opts.currency} onChange={(e) => setOpts({ ...opts, currency: e.target.value })}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
          </div>
        </div>
      )}

      {parsed && (
        <div className="tl-panel">
          <h3 className="em-heading">Review</h3>
          {parsed.error ? <InlineError>{parsed.error}</InlineError> : (
            <>
              <p aria-live="polite">
                <strong>{picked.length} {picked.length === 1 ? 'expense' : 'expenses'} ticked</strong>
                {picked.length > 0 && `: ${Object.entries(totals).map(([c, n]) => formatMoney(n, c)).join(', ')}`}.
              </p>
              <ul className="tl-muted em-small em-import-notes">
                {duplicates > 0 && <li>{duplicates} {duplicates === 1 ? 'is' : 'are'} already in your records, so {duplicates === 1 ? 'it is' : 'they are'} unticked.</li>}
                {parsed.incoming > 0 && <li>{parsed.incoming} incoming {parsed.incoming === 1 ? 'payment was' : 'payments were'} left out: the Expense Manager counts spending.</li>}
                {parsed.zero > 0 && <li>{parsed.zero} {parsed.zero === 1 ? 'row has' : 'rows have'} a zero amount and {parsed.zero === 1 ? 'was' : 'were'} left out.</li>}
                {parsed.problems.length > 0 && (
                  <li>
                    <details>
                      <summary>{parsed.problems.length} {parsed.problems.length === 1 ? 'row was' : 'rows were'} skipped</summary>
                      <ul>{parsed.problems.slice(0, 100).map((p) => <li key={p.line}>Line {p.line}: {p.why}{p.text ? ` (${p.text})` : ''}</li>)}</ul>
                    </details>
                  </li>
                )}
              </ul>
              {rows.length > 0 && (
                <>
                  <div className="tl-row tl-gap">
                    <button type="button" className="tl-btn secondary em-btn-sm" onClick={() => setAll(true)}>Tick all</button>
                    <button type="button" className="tl-btn secondary em-btn-sm" onClick={() => setAll(false)}>Untick all</button>
                  </div>
                  <div className="em-table-wrap">
                    <table className="tl-table em-table em-import-table">
                      <thead><tr><th scope="col"><span className="sr-only">Import</span></th><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Category</th><th scope="col">Amount</th></tr></thead>
                      <tbody>
                        {rows.slice(0, shown).map((r) => (
                          <tr key={r.line} className={included(r) ? '' : 'em-import-off'}>
                            <td><input type="checkbox" checked={included(r)} aria-label={`Import ${r.description} on ${formatDate(r.date)}`} onChange={(e) => choose(r.line, { include: e.target.checked })} /></td>
                            <td>{formatDate(r.date)}</td>
                            <td className="em-import-desc">{r.description}{r.duplicate && <span className="tl-muted em-small"> · already recorded</span>}</td>
                            <td>
                              <select aria-label={`Category for ${r.description}`} value={categoryOf(r)} onChange={(e) => choose(r.line, { category: e.target.value })}>
                                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                              </select>
                            </td>
                            <td>{formatMoney(r.amount, r.currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {rows.length > shown && <button type="button" className="tl-btn secondary tl-gap" onClick={() => setShown((n) => n + SHOWN)}>Show more ({rows.length - shown} left)</button>}
                </>
              )}
              <div className="em-form tl-gap">
                <Field id="imp-bank" label="Remember these column settings as (optional)">
                  <input id="imp-bank" type="text" value={bank} placeholder="e.g. Salary account" onChange={(e) => setBank(e.target.value)} maxLength={60} />
                </Field>
              </div>
              <p className="tl-muted em-small">Statements with the same column headings will open with these settings next time.</p>
              <InlineError>{error}</InlineError>
              <div className="tl-row tl-gap">
                <button type="button" className="tl-btn" disabled={!picked.length} onClick={submit}>Import {picked.length} {picked.length === 1 ? 'expense' : 'expenses'}</button>
                <button type="button" className="tl-btn secondary" onClick={onCancel}>Cancel</button>
              </div>
            </>
          )}
        </div>
      )}
      {parsed && (
        <Walkthrough build={walk} label="Show me how a row was read" note="using your statement">
          <FollowRow table={table} line={line} onChange={setFollow} />
        </Walkthrough>
      )}
    </div>
  );
}
