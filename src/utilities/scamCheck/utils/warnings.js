// The warning signs a link can show. Each is a plain statement of what is odd, never a verdict.
import { labelsOf, registrableDomain } from './domain';

// Services whose links hide the real destination.
const SHORTENERS = new Set([
  'bit.ly', 'bitly.com', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'v.gd', 'buff.ly', 'rebrand.ly', 'rb.gy',
  'cutt.ly', 't.ly', 'tiny.cc', 'shorturl.at', 'shorturl.asia', 'bit.do', 's.id', 'lnkd.in', 'qrco.de', 'qr.ae', 'x.gd',
  'clck.ru', 'soo.gd', 'shorte.st', 'adf.ly', 'tr.im', 'db.tt', 'amzn.to', 'urlz.fr', 'u.to',
]);

// Endings that are cheap to register and turn up often in scam links. Honest sites use them too.
const UNUSUAL_ENDINGS = new Set([
  'top', 'xyz', 'icu', 'cyou', 'cfd', 'sbs', 'bond', 'click', 'link', 'buzz', 'rest', 'quest', 'monster', 'lol', 'pw',
  'tk', 'ml', 'ga', 'cf', 'gq', 'zip', 'mov', 'cam', 'vip', 'win', 'loan', 'men', 'bid', 'date', 'review', 'country',
  'stream', 'download', 'racing', 'party', 'trade', 'accountant', 'science', 'faith', 'cricket', 'support', 'work', 'live',
]);

// Names scammers borrow, with domains that really belong to them.
// `wholeWord`: short or everyday names, matched only on their own or joined to a scam word ("ups", "apple").
// `skipPath`: everyday words, ignored after the first "/".
const BRANDS = [
  { name: 'PayPal', key: 'paypal', domains: ['paypal.com', 'paypal.me', 'paypal.co.uk'] },
  { name: 'Apple', key: 'apple', wholeWord: true, skipPath: true, domains: ['apple.com', 'apple.co', 'icloud.com'] },
  { name: 'iCloud', key: 'icloud', domains: ['icloud.com', 'apple.com'] },
  { name: 'Microsoft', key: 'microsoft', domains: ['microsoft.com', 'microsoftonline.com', 'live.com', 'office.com'] },
  { name: 'Google', key: 'google', domains: ['google.com', 'google.ae', 'google.co.uk', 'google.co.in', 'google.de', 'google.fr', 'google.es', 'google.it', 'google.ca', 'google.com.au', 'google.com.sa', 'goo.gl', 'googleapis.com'] },
  { name: 'Amazon', key: 'amazon', wholeWord: true, skipPath: true, domains: ['amazon.com', 'amazon.ae', 'amazon.sa', 'amazon.co.uk', 'amazon.de', 'amazon.fr', 'amazon.it', 'amazon.es', 'amazon.in', 'amazon.ca', 'amazon.com.au', 'amazon.com.tr', 'amazon.co.jp', 'amazonaws.com'] },
  { name: 'Netflix', key: 'netflix', domains: ['netflix.com'] },
  { name: 'Facebook', key: 'facebook', domains: ['facebook.com', 'fb.com'] },
  { name: 'Instagram', key: 'instagram', domains: ['instagram.com'] },
  { name: 'WhatsApp', key: 'whatsapp', domains: ['whatsapp.com', 'whatsapp.net', 'wa.me'] },
  { name: 'LinkedIn', key: 'linkedin', domains: ['linkedin.com', 'lnkd.in'] },
  { name: 'DHL', key: 'dhl', wholeWord: true, domains: ['dhl.com', 'dhl.de', 'dhl.fr', 'dhl.co.uk'] },
  { name: 'FedEx', key: 'fedex', domains: ['fedex.com'] },
  { name: 'UPS', key: 'ups', wholeWord: true, skipPath: true, domains: ['ups.com'] },
  { name: 'USPS', key: 'usps', wholeWord: true, domains: ['usps.com'] },
  { name: 'Royal Mail', key: 'royalmail', domains: ['royalmail.com'] },
  { name: 'Aramex', key: 'aramex', domains: ['aramex.com'] },
  { name: 'Emirates Post', key: 'emiratespost', domains: ['emiratespost.ae'] },
  { name: 'Etisalat', key: 'etisalat', domains: ['etisalat.ae', 'etisalat.com'] },
  { name: 'Salik', key: 'salik', wholeWord: true, domains: ['salik.ae'] },
  { name: 'Dubai Police', key: 'dubaipolice', domains: ['dubaipolice.gov.ae'] },
  { name: 'Emirates NBD', key: 'emiratesnbd', domains: ['emiratesnbd.com'] },
  { name: 'HSBC', key: 'hsbc', wholeWord: true, domains: ['hsbc.com', 'hsbc.ae', 'hsbc.co.uk', 'hsbc.com.hk'] },
  { name: 'Bank of America', key: 'bankofamerica', domains: ['bankofamerica.com'] },
  { name: 'Wells Fargo', key: 'wellsfargo', domains: ['wellsfargo.com'] },
  { name: 'IRS', key: 'irs', wholeWord: true, domains: ['irs.gov'] },
  { name: 'E-ZPass', key: 'ezpass', domains: ['e-zpassny.com', 'ezpassnj.com', 'e-zpassiag.com'] },
];

// Sites where anyone can make a page named after a company, so a brand in the path means little.
const PUBLIC_PAGES = new Set(['github.com', 'gitlab.com', 'wikipedia.org', 'reddit.com', 'medium.com', 'youtube.com', 'x.com', 'twitter.com']);

// Options that usually hold the address a link passes you on to.
const REDIRECT_OPTIONS = /^(url|u|q|link|to|goto|go|target|dest|destination|continue|next|return|returnurl|redirect|redirect_uri|redirect_url|redir|r)$/i;
const ADDRESS_IN_TEXT = /https?:[/\\]+([^\s/\\?#&"'<>]+)/i;
const BARE_HOST = /^(?:https?:)?(?:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?:[/?#:]|$)/i;

const decoded = (text) => {
  try {
    return decodeURIComponent(text);
  } catch (e) {
    return text;
  }
};

// The website another address tucked inside this link would send you to, if it is a different one.
function passedOnTo(url, domain) {
  const options = [...url.searchParams].filter(([name]) => REDIRECT_OPTIONS.test(name)).map(([, value]) => value);
  const inside = [url.search, url.hash, url.pathname].map(decoded).join(' ');
  const hosts = [
    ...options.map((v) => (BARE_HOST.exec(v) || [])[1]),
    (ADDRESS_IN_TEXT.exec(inside) || [])[1],
  ].filter(Boolean);
  const others = hosts.map((h) => registrableDomain(h) || h.toLowerCase()).filter((d) => d !== domain);
  return others[0] || null;
}

// Words scammers glue onto a brand name ("appleid", "upsdelivery").
const SCAM_WORDS = '(?:id|support|help|secure|verify|login|account|online|pay|payment|refund|delivery|redelivery|express|parcel|post|track|tracking|prime)';

// Digits scammers type in place of letters ("paypa1", "amaz0n").
const asLetters = (s) => s.replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's');

// Does the brand's name appear in this text, as written or spread over "-" and "." ("emirates-post")?
function mentions(text, brand) {
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const candidates = words.flatMap((w, i) => [w, w + (words[i + 1] || ''), w + (words[i + 1] || '') + (words[i + 2] || '')]);
  // Longer, made-up names are caught anywhere inside a word ("paypalsecure").
  const pattern = new RegExp(brand.wholeWord ? `^${SCAM_WORDS}*${brand.key}${SCAM_WORDS}*$` : brand.key);
  return candidates.some((c) => pattern.test(c) || pattern.test(asLetters(c)));
}

function borrowedBrands({ url, host, domain }) {
  const beforePath = `${url.username} ${host}`;
  let path = url.pathname;
  try {
    path = decodeURIComponent(path);
  } catch (e) {
    // keep the encoded form
  }
  // Matched on the end of the host too: "googleapis.com" counts as a suffix of its own, so each
  // subdomain of it has a different registrable domain.
  const pathCounts = !PUBLIC_PAGES.has(domain);
  const belongsTo = (b) => b.domains.some((d) => domain === d || host === d || host.endsWith(`.${d}`));
  return BRANDS.filter(
    (b) => !belongsTo(b) && (mentions(beforePath, b) || (pathCounts && !b.skipPath && mentions(path, b)))
  );
}

export function linkWarnings(link) {
  const { url, host, domain, isIp } = link;
  if (!url) {
    return [{ id: 'unreadable', title: 'This address is broken or disguised', detail: 'It starts like a web link but cannot be read as one. Do not try to open it.' }];
  }
  const out = [];
  const add = (id, title, detail) => out.push({ id, title, detail });

  if (url.username || url.password) {
    add('at-sign', 'Uses the “@” trick', `Everything before the “@” is ignored. This link really opens ${domain}.`);
  }
  if (isIp) {
    add('ip', 'The address is a number, not a name', 'Companies almost never send links to a bare number like this.');
  }
  if (labelsOf(host).some((label) => label.startsWith('xn--'))) {
    add('lookalike', 'Contains letters that can imitate others', `The name uses characters outside plain a–z. Computers read it as ${host}, which may not be the name it looks like.`);
  }
  if (SHORTENERS.has(domain)) {
    add('shortener', 'Shortened link', `${domain} forwards you somewhere else, and you cannot see where without opening it.`);
  }
  const ending = isIp ? '' : labelsOf(host).pop();
  if (UNUSUAL_ENDINGS.has(ending)) {
    add('ending', `Unusual ending “.${ending}”`, `Addresses ending in .${ending} are often used by scams. Banks, delivery firms and government offices rarely use them.`);
  }
  const next = passedOnTo(url, domain);
  if (next) {
    add('redirect', 'Passes you on to another website', `This link has another address inside it and may send you on to ${next}. Do not trust a link just because it starts with a familiar name.`);
  }
  borrowedBrands(link).forEach((brand) => {
    add('brand', `Mentions ${brand.name}, but is a different website`, `The real website is ${domain}. This tool does not know it as one of ${brand.name}’s addresses.`);
  });
  return out;
}
