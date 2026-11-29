// Finds the links in pasted text and reads them with the URL API. Nothing is ever opened or fetched.
import { hasKnownEnding, labelsOf, registrableDomain } from './domain';

// Browsers also accept "http:\\site" and "http:/site", so those count as links too.
const WITH_SCHEME = /(?:https?|ftp):[/\\]+[^\s<>"“”]+/giu;
// A link typed without "http://": maybe "name@", then dotted labels, a port and a path.
// The repeat limits (far above any real address) stop a huge pasted blob from freezing the page.
const BARE = /(?:[\p{L}\p{N}._%+-]{1,64}@)?(?:\d{1,3}(?:\.\d{1,3}){3}(?![\p{N}.]\p{N})|(?:[\p{L}\p{M}\p{N}-]{1,63}\.){1,40}[\p{L}\p{M}\p{N}-]{2,63})(?::\d{1,5})?(?:[/?#][^\s<>"“”]*)?/gu;
// A bare match that starts straight after one of these is the tail of something else.
const JOINED = /[\p{L}\p{M}\p{N}/\\.@_-]/u;
const BRACKETS = { ')': '(', ']': '[', '}': '{' };
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
// Punctuation and symbols that never belong in a website name. (The ideographic full stop does: it works as a dot.)
const RUN_ON = /[,;，、！？；：（）—–]|\p{So}/u;
// Endings common enough that "Paypal-Secure.Com" is a link and not a missing space.
const COMMON_ENDING = /^(com|net|org|top|xyz)$/i;

// Cuts off words typed straight after the website name ("evil.top,now"). Anything before an "@"
// is kept, so the cut can never hide the website that would really open.
function cutRunOn(link) {
  const [, scheme = '', authority] = link.match(/^([a-z]+:[/\\]+)?([^/\\?#]*)/i);
  const at = authority.lastIndexOf('@') + 1;
  const stop = authority.slice(at).search(RUN_ON);
  return stop === -1 ? link : scheme + authority.slice(0, at + stop);
}

// Drops the full stop, comma or closing bracket that belongs to the sentence, not the link.
function trimEnd(link) {
  // How many more of each closing bracket than opening ones the link has.
  const extra = {};
  Object.entries(BRACKETS).forEach(([close, open]) => {
    extra[close] = link.split(close).length - link.split(open).length;
  });
  let end = link.length;
  for (; end > 0; end -= 1) {
    const last = link[end - 1];
    if (extra[last] > 0) extra[last] -= 1;
    else if (!/[.,;:!?'’»*…。，！—–\u{FE0F}]|\p{So}/u.test(last)) break;
  }
  return link.slice(0, end);
}

// The part of a matched string that is the link itself.
const tidy = (match) => trimEnd(cutRunOn(match));

function parse(href) {
  try {
    return new URL(href);
  } catch (e) {
    return null;
  }
}

function describe(text, url) {
  const host = labelsOf(url.hostname).join('.');
  const isIp = IPV4.test(host) || host.startsWith('[');
  return { text, url, host, isIp, domain: isIp ? host : registrableDomain(host) || host };
}

// Is this scheme-less match really a link, and not an email address, a file name or a missing space?
// `alone` means it is the only thing pasted, so there is no sentence it could be part of.
function bareLink(text, alone) {
  const url = parse(`http://${text}`);
  if (!url) return null;
  const hasPath = /[/?#]/.test(text);
  const authority = text.split(/[/?#]/)[0];
  const at = authority.lastIndexOf('@');
  // "name@bank.com" is an email address; "paypal.com@evil.top" is a disguised link.
  if (at !== -1 && !hasPath && !/\.(com|net|org|gov|edu|co\.[a-z]{2})$/i.test(authority.slice(0, at))) return null;
  const written = authority.slice(at + 1).replace(/:\d+$/, '');
  if (IPV4.test(written)) return alone || hasPath || /:\d+$/.test(authority) ? describe(text, url) : null;
  const ending = written.split('.').pop();
  // "Thanks.It is urgent" is a missing space, not a link.
  const sentenceBreak = /^\p{Lu}\p{Ll}+$/u.test(ending) && !COMMON_ENDING.test(ending);
  if (sentenceBreak && !alone && !hasPath && !/^www\./i.test(written)) return null;
  return hasKnownEnding(url.hostname) ? describe(text, url) : null;
}

// Returns the links in order, and `rest`: the message with the links blanked out.
export function findLinks(message) {
  const found = [];
  const withoutSchemeLinks = message.replace(WITH_SCHEME, (match, index) => {
    const text = tidy(match);
    const url = parse(text);
    found.push({ index, link: url ? describe(text, url) : { text, url: null, host: '', isIp: false, domain: null } });
    return ' '.repeat(match.length);
  });
  const rest = withoutSchemeLinks.replace(BARE, (match, index) => {
    if (index > 0 && JOINED.test(withoutSchemeLinks[index - 1])) return match;
    const text = tidy(match);
    const link = bareLink(text, text === tidy(message.trim()));
    if (!link) return match;
    found.push({ index, link });
    return ' '.repeat(text.length) + match.slice(text.length);
  });
  const seen = new Set();
  const links = found
    .sort((a, b) => a.index - b.index)
    .map((f) => f.link)
    .filter((link) => {
      const key = link.url ? link.url.href.replace(/^[a-z]+:/, '') : link.text;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return { links, rest };
}
