import React, { useDeferredValue, useMemo } from 'react';
import { ClearableTextarea } from '../../components/ClearableTextarea';
import { useToolState } from '../../utils/toolState';
import { checkMessage } from './utils/check';
import { SUFFIX_DATA_DATE } from './utils/suffixData';

const EXAMPLE = 'Emirates Post: your parcel is held. Pay the AED 7.35 fee within 24 hours to avoid return: https://emiratespost.ae@parcel-redelivery.top/pay';
const NOTHING_FOUND = 'No common warning signs found. Still check with the sender another way.';

const ExternalLink = ({ href, children }) => (
  <a href={href} target="_blank" rel="noreferrer">{children}</a>
);

function Warning({ title, children }) {
  return (
    <li>
      <strong><span aria-hidden="true">⚠ </span>{title}</strong>
      <span>{children}</span>
    </li>
  );
}

function destinationLabel(link) {
  if (link.isIp) return 'This link goes to an IP address';
  // A shortener forwards somewhere we cannot see.
  return link.warnings.some((w) => w.id === 'shortener') ? 'This link goes first to a shortener' : 'This link goes to the website';
}

// What was pasted is only ever shown as text: nothing here links to it or loads it.
function LinkReport({ link }) {
  return (
    <section className={`tl-panel sc-link ${link.warnings.length ? 'sc-flagged' : ''}`}>
      {link.domain ? (
        <>
          <div className="tl-label">{destinationLabel(link)}</div>
          <div className="sc-domain">{link.domain}</div>
          <div className="sc-kind tl-muted">{link.isIp ? 'IP address: a number, not a website name.' : 'A website name, not an IP address.'}</div>
        </>
      ) : (
        <strong>This link cannot be read</strong>
      )}
      <div className="tl-label tl-gap">As written</div>
      <code className="sc-written">{link.text}</code>
      {link.warnings.length ? (
        <ul className="sc-list">
          {link.warnings.map((w) => <Warning key={`${w.id}-${w.title}`} title={w.title}>{w.detail}</Warning>)}
        </ul>
      ) : (
        <p className="sc-none">{NOTHING_FOUND}</p>
      )}
    </section>
  );
}

export function ScamCheck() {
  const [text, setText] = useToolState('text', '');
  const deferred = useDeferredValue(text);
  const result = useMemo(() => (deferred.trim() ? checkMessage(deferred) : null), [deferred]);
  const warnings = result ? result.links.reduce((n, l) => n + l.warnings.length, 0) + result.phrases.length : 0;

  return (
    <div className="tl-container">
      <h2 className="tl-title">🎣 Scam Link Checker</h2>
      <p className="tl-desc">Got an unexpected text or email? See which website each link points to and what looks wrong, before you tap anything.</p>
      <div className="tl-panel">
        <label className="tl-label" htmlFor="sc-in">Paste a link or the whole message</label>
        <ClearableTextarea
          id="sc-in"
          className="tl-textarea sc-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          placeholder="Your parcel is held. Pay the fee at…"
        />
        <div className="tl-row tl-gap">
          <button type="button" className="tl-btn secondary" onClick={() => setText(EXAMPLE)}>Try an example</button>
          <span className="tl-muted">Nothing you paste is opened or sent anywhere.</span>
        </div>
      </div>

      <div aria-live="polite">
        {result && (
          <p className={`sc-summary ${warnings ? 'sc-summary-warn' : ''}`}>
            {warnings ? `${warnings} warning ${warnings === 1 ? 'sign' : 'signs'} found. Do not tap the link or reply until you have checked another way.` : NOTHING_FOUND}
          </p>
        )}
      </div>

      {result && result.links.length === 0 && <p className="tl-muted">No links found in this text.</p>}
      {result && result.links.map((link) => <LinkReport key={link.text} link={link} />)}

      {result && result.phrases.length > 0 && (
        <section className="tl-panel sc-flagged">
          <strong>Wording to be careful with</strong>
          <ul className="sc-list">
            {result.phrases.map((p) => <Warning key={p.id} title={p.label}>Found “{p.found}”. {p.explain}</Warning>)}
          </ul>
        </section>
      )}

      <section className="tl-panel sc-advice">
        <strong>What to do instead</strong>
        <ol>
          <li>Do not tap the link, open attachments, call the number in the message or reply.</li>
          <li>Ask yourself: do I have an account with this company, or know this person?</li>
          <li>If it might be real, open the official app, or type the web address you already know, or call the number on your card or bill.</li>
          <li>Report it, then delete it. Use your phone’s “report junk” button or tell your bank. In the US, forward scam texts to 7726 and report at <ExternalLink href="https://reportfraud.ftc.gov/">ReportFraud.ftc.gov</ExternalLink>.</li>
          <li>If you already paid or gave a password, call your bank now and change that password.</li>
        </ol>
        <p className="tl-muted">
          Based on the <ExternalLink href="https://consumer.ftc.gov/articles/how-recognize-avoid-phishing-scams">US Federal Trade Commission’s advice on phishing</ExternalLink>.
        </p>
      </section>

      <p className="tl-muted sc-foot">
        This tool only looks for common warning signs in the text. It cannot tell whether a website is honest. Website names are worked out with
        the <ExternalLink href="https://publicsuffix.org/">Public Suffix List</ExternalLink>, data as of {SUFFIX_DATA_DATE}.
      </p>
    </div>
  );
}
