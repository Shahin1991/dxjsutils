import React, { useEffect, useRef, useState } from 'react';
import { useToolState } from '../../utils/toolState';
import { askToPersist } from '../../utils/storage';
import { today as todayISO } from '../dueDates/utils/schedule';
import { GRADES, MAX_CARDS, MAX_TEXT, addCards, addDeck, dayWords, deckStats, dueCards, grade, newDeck, parseBulk, previewDays, removeCard, removeDeck, renameDeck, resetProgress, updateCard } from './utils/cards';
import { STORAGE_KEY, loadState, readRecovery, saveState } from './utils/store';

const TABS = [['study', 'Study'], ['cards', 'Cards']];

export function Flashcards() {
  const [{ state, warning, recoverable }, setStore] = useState(loadState);
  const [saveFailed, setSaveFailed] = useState(false);
  const [tab, setTab] = useToolState('tab', 'study');
  const [deckId, setDeckId] = useToolState('deck', null);
  const [now, setNow] = useState(todayISO);
  const [queue, setQueue] = useState(null); // ids still to answer this session, or null before starting
  const [shown, setShown] = useState(false);
  const [stats, setStats] = useState({ done: 0, again: 0 });
  const [newName, setNewName] = useState('');
  const [bulk, setBulk] = useState('');
  const [bulkMsg, setBulkMsg] = useState('');
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  const deck = state.decks.find((d) => d.id === deckId) || state.decks[0] || null;

  useEffect(() => {
    const id = setInterval(() => setNow(todayISO()), 60 * 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setStore(loadState());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const commit = (next) => {
    const prev = stateRef.current;
    const value = typeof next === 'function' ? next(prev) : next;
    if (!prev.decks.some((d) => d.cards.length) && value.decks.some((d) => d.cards.length)) askToPersist();
    setSaveFailed(!saveState(value));
    stateRef.current = value;
    setStore((s) => ({ ...s, state: value }));
  };

  const pickDeck = (id) => {
    setDeckId(id);
    setQueue(null);
    setShown(false);
    setEditing(null);
    setConfirmDelete(false);
  };

  const startSession = () => {
    setQueue(dueCards(deck, now).map((c) => c.id));
    setShown(false);
    setStats({ done: 0, again: 0 });
  };

  const current = queue && queue.length ? deck.cards.find((c) => c.id === queue[0]) : null;

  const answer = (q) => {
    if (!current) return;
    const next = grade(current, q, now);
    commit((s) => updateCard(s, deck.id, next));
    setQueue((qu) => (q < 3 ? [...qu.slice(1), current.id] : qu.slice(1)));
    setStats((st) => ({ done: st.done + 1, again: st.again + (q < 3 ? 1 : 0) }));
    setShown(false);
  };

  // Keys: Space or Enter shows the answer, 1-4 grade it. Left alone while typing or when a dialog is open.
  const keyRef = useRef();
  keyRef.current = (e) => {
    if (tab !== 'study' || !current || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || t === 'BUTTON' || document.querySelector('[role="dialog"]')) return;
    if (!shown && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      setShown(true);
    } else if (shown && /^[1-4]$/.test(e.key)) {
      e.preventDefault();
      answer(GRADES[Number(e.key) - 1].q);
    }
  };
  useEffect(() => {
    const h = (e) => keyRef.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const createDeck = (e) => {
    e.preventDefault();
    const d = newDeck(newName);
    commit((s) => addDeck(s, d));
    setNewName('');
    pickDeck(d.id);
    setTab('cards');
  };

  const addBulk = (e) => {
    e.preventDefault();
    const { cards, skipped } = parseBulk(bulk, now);
    const room = MAX_CARDS - state.decks.reduce((n, d) => n + d.cards.length, 0);
    const take = cards.slice(0, Math.max(0, room));
    if (take.length) commit((s) => addCards(s, deck.id, take));
    setBulk(skipped.length ? skipped.join('\n') : '');
    const parts = [take.length ? `Added ${take.length} card${take.length === 1 ? '' : 's'}.` : 'No cards added.'];
    if (skipped.length) parts.push(`${skipped.length} line${skipped.length === 1 ? ' was' : 's were'} left in the box: each needs text before and after a | sign.`);
    if (take.length < cards.length) parts.push('The card limit was reached.');
    setBulkMsg(parts.join(' '));
    setQueue(null);
  };

  const s = deck ? deckStats(deck, now) : null;

  return (
    <div className="tl-container">
      <h2 className="tl-title">🗂️ Flashcards</h2>
      <p className="tl-desc">Make decks and study them with spaced repetition: cards you know come back less often, cards you miss come back sooner. Your cards stay on this device.</p>

      {warning && (
        <p className="tl-err" role="alert">
          ⚠ {warning} {recoverable && readRecovery() && 'The old data is kept in this browser under "flashcards:unreadable".'}
        </p>
      )}
      {saveFailed && <p className="tl-err" role="alert">⚠ Your latest change could not be saved. Storage may be full or blocked.</p>}

      <div className="tl-panel">
        <div className="tl-row tl-gap fc2-deckbar">
          {state.decks.length > 0 && (
            <div>
              <label className="tl-label" htmlFor="fc2-deck">Deck</label>
              <select id="fc2-deck" value={deck?.id || ''} onChange={(e) => pickDeck(e.target.value)}>
                {state.decks.map((d) => {
                  const st = deckStats(d, now);
                  return <option key={d.id} value={d.id}>{d.name} ({st.due} due)</option>;
                })}
              </select>
            </div>
          )}
          <form onSubmit={createDeck} className="fc2-new">
            <label className="tl-label" htmlFor="fc2-new">New deck</label>
            <div className="tl-row tl-gap">
              <input id="fc2-new" value={newName} maxLength={80} placeholder="e.g. Spanish verbs" onChange={(e) => setNewName(e.target.value)} />
              <button type="submit" className="tl-btn">Create</button>
            </div>
          </form>
        </div>
      </div>

      {!deck && <p className="tl-muted">No decks yet. Name one above, then add cards to it.</p>}

      {deck && (
        <>
          <div className="tl-row fc-tabs" role="tablist" aria-label="Flashcards views">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={`tl-btn ${tab === id ? '' : 'secondary'}`} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>

          {tab === 'study' && (
            <div className="tl-panel" aria-live="polite">
              {!queue && (
                <>
                  <p><strong>{s.due}</strong> due today · {s.total} cards · {s.fresh} new · {s.learned} well known</p>
                  {s.total === 0 && <p className="tl-muted">This deck has no cards yet. Add some in the Cards tab.</p>}
                  {s.total > 0 && s.due === 0 && <p className="tl-muted">Nothing is due today. Come back tomorrow, or add more cards.</p>}
                  <button type="button" className="tl-btn" disabled={s.due === 0} onClick={startSession}>Study {s.due} due card{s.due === 1 ? '' : 's'}</button>
                </>
              )}
              {queue && current && (
                <>
                  <p className="tl-muted">{queue.length} left · {stats.done} answered</p>
                  <div className="fc2-card">
                    <p className="fc2-side">Question</p>
                    <p className="fc2-text">{current.front}</p>
                    {shown && (
                      <>
                        <hr />
                        <p className="fc2-side">Answer</p>
                        <p className="fc2-text">{current.back}</p>
                      </>
                    )}
                  </div>
                  {!shown ? (
                    <button type="button" className="tl-btn" onClick={() => setShown(true)}>Show answer <span className="tl-muted">(Space)</span></button>
                  ) : (
                    <div className="fc2-grades" role="group" aria-label="How well did you know it?">
                      {GRADES.map((g, i) => (
                        <button key={g.id} type="button" className={`tl-btn ${g.id === 'good' ? '' : 'secondary'}`} onClick={() => answer(g.q)}>
                          {g.label}
                          <small>{dayWords(previewDays(current, g.q, now))} · key {i + 1}</small>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
              {queue && !current && (
                <>
                  <p><strong>Session finished.</strong> {stats.done} answer{stats.done === 1 ? '' : 's'}{stats.again ? `, ${stats.again} to repeat` : ''}.</p>
                  <button type="button" className="tl-btn secondary" onClick={() => setQueue(null)}>Back to deck</button>
                </>
              )}
            </div>
          )}

          {tab === 'cards' && (
            <div className="tl-panel">
              <form onSubmit={addBulk}>
                <label className="tl-label" htmlFor="fc2-bulk">Add cards: one per line, question | answer</label>
                <textarea id="fc2-bulk" rows={5} value={bulk} placeholder={'capital of France | Paris\n7 × 8 | 56'} spellCheck={false} onChange={(e) => setBulk(e.target.value)} />
                <div className="tl-row tl-gap">
                  <button type="submit" className="tl-btn" disabled={!bulk.trim()}>Add cards</button>
                </div>
                {bulkMsg && <p className="tl-muted" role="status">{bulkMsg}</p>}
              </form>

              <h3 className="fg-h">Cards in this deck ({deck.cards.length})</h3>
              {deck.cards.length === 0 && <p className="tl-muted">No cards yet.</p>}
              {deck.cards.length > 0 && (
                <div className="fg-table-wrap">
                  <table className="tl-table">
                    <thead><tr><th scope="col">Question</th><th scope="col">Answer</th><th scope="col">Next review</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                    <tbody>
                      {deck.cards.map((c) => (
                        <tr key={c.id}>
                          {editing && editing.id === c.id ? (
                            <>
                              <td><input aria-label="Question" value={editing.front} maxLength={MAX_TEXT} onChange={(e) => setEditing({ ...editing, front: e.target.value })} /></td>
                              <td><input aria-label="Answer" value={editing.back} maxLength={MAX_TEXT} onChange={(e) => setEditing({ ...editing, back: e.target.value })} /></td>
                              <td />
                              <td>
                                <button type="button" className="tl-btn" disabled={!editing.front.trim() || !editing.back.trim()} onClick={() => { commit((st) => updateCard(st, deck.id, { ...c, front: editing.front.trim(), back: editing.back.trim() })); setEditing(null); }}>Save</button>{' '}
                                <button type="button" className="tl-btn secondary" onClick={() => setEditing(null)}>Cancel</button>
                              </td>
                            </>
                          ) : (
                            <>
                              <td>{c.front}</td>
                              <td>{c.back}</td>
                              <td>{c.due <= now ? 'Due' : c.due}</td>
                              <td>
                                <button type="button" className="tl-btn secondary" aria-label={`Edit card: ${c.front}`} onClick={() => setEditing({ id: c.id, front: c.front, back: c.back })}>Edit</button>{' '}
                                <button type="button" className="tl-btn secondary" aria-label={`Delete card: ${c.front}`} onClick={() => { commit((st) => removeCard(st, deck.id, c.id)); setQueue(null); }}>Delete</button>
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <h3 className="fg-h">This deck</h3>
              <div className="tl-row tl-gap">
                <label className="tl-label" htmlFor="fc2-rename">Rename</label>
                <input id="fc2-rename" key={deck.id} defaultValue={deck.name} maxLength={80} onBlur={(e) => commit((st) => renameDeck(st, deck.id, e.target.value))} />
                <button type="button" className="tl-btn secondary" disabled={!deck.cards.length} onClick={() => { commit((st) => resetProgress(st, deck.id, now)); setQueue(null); }}>Reset progress</button>
                {!confirmDelete ? (
                  <button type="button" className="tl-btn secondary" onClick={() => setConfirmDelete(true)}>Delete deck…</button>
                ) : (
                  <>
                    <button type="button" className="tl-btn" onClick={() => { commit((st) => removeDeck(st, deck.id)); pickDeck(null); }}>Yes, delete “{deck.name}”</button>
                    <button type="button" className="tl-btn secondary" onClick={() => setConfirmDelete(false)}>Keep it</button>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}
      <p className="tl-muted">Spaced repetition uses the SM-2 method. Cards you miss return in the same session; the app only knows a card is due when you open it. Your decks are included in Backup & Restore.</p>
    </div>
  );
}
