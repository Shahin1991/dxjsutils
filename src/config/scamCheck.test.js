import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ScamCheck } from '../utilities/scamCheck/ScamCheck';
import { registrableDomain } from '../utilities/scamCheck/utils/domain';
import { checkMessage } from '../utilities/scamCheck/utils/check';

describe('registrableDomain', () => {
  // Cases follow the Public Suffix List's own test file (publicsuffix.org).
  test.each([
    ['example.com', 'example.com'],
    ['a.b.example.com', 'example.com'],
    ['WWW.Example.COM.', 'example.com'],
    ['a.b.example.uk.com', 'example.uk.com'],
    ['secure.login.bank.co.ae', 'bank.co.ae'],
    ['evil.github.io', 'evil.github.io'], // private section: each user is a separate site
    ['b.test.ck', 'b.test.ck'], // *.ck wildcard
    ['www.www.ck', 'www.ck'], // !www.ck exception
    ['www.city.kawasaki.jp', 'city.kawasaki.jp'],
    ['www.xn--85x722f.xn--55qx5d.cn', 'xn--85x722f.xn--55qx5d.cn'], // 食狮.公司.cn
    ['a.example.notalistedending', 'example.notalistedending'],
  ])('%s → %s', (host, domain) => {
    expect(registrableDomain(host)).toBe(domain);
  });

  test.each(['com', 'co.uk', 'test.ck', 'github.io', 'localhost', ''])('"%s" has no registrable domain', (host) => {
    expect(registrableDomain(host)).toBeNull();
  });
});

describe('checkMessage: finding links', () => {
  const domains = (text) => checkMessage(text).links.map((l) => l.domain);

  test('pulls every link out of a message and names the real website', () => {
    const r = checkMessage('Your parcel is held. Pay at https://emirates-post.delivery-fee.top/pay?id=9, or see www.example.co.uk.');
    expect(r.links.map((l) => [l.text, l.domain, l.isIp])).toEqual([
      ['https://emirates-post.delivery-fee.top/pay?id=9', 'delivery-fee.top', false],
      ['www.example.co.uk', 'example.co.uk', false],
    ]);
  });

  test('finds links typed without http, once each, and drops the punctuation around them', () => {
    expect(domains('Go to paypa1-secure.top/login! (or bit.ly/x1Y). Again: paypa1-secure.top/login')).toEqual(['paypa1-secure.top', 'bit.ly']);
    expect(domains('see https://en.wikipedia.org/wiki/Fish_(food))')).toEqual(['wikipedia.org']);
    expect(checkMessage('see https://en.wikipedia.org/wiki/Fish_(food))').links[0].text).toBe('https://en.wikipedia.org/wiki/Fish_(food)');
  });

  test('does not mistake ordinary writing or email addresses for links', () => {
    expect(domains('Dear customer,e.g. pay 3.50 for v1.2.3.4 of report.pdf.Then reply to help@bank.com or john.smith@mail.co.uk. Thanks.It is urgent')).toEqual([]);
  });

  test('says when the address is a number, however it is disguised', () => {
    const r = checkMessage('http://192.168.10.5/bank http://3232238085/ 10.0.0.7:8080/login http://[2001:db8::1]/');
    expect(r.links.map((l) => [l.domain, l.isIp])).toEqual([
      ['192.168.10.5', true],
      ['192.168.10.5', true],
      ['10.0.0.7', true],
      ['[2001:db8::1]', true],
    ]);
  });

  test('capitals do not hide a link', () => {
    expect(domains('Go to Evil.Top/pay now')).toEqual(['evil.top']);
    expect(domains('Visit www.Evil.Com today')).toEqual(['evil.com']);
    expect(domains('Log in at Paypal-Secure.Com today')).toEqual(['paypal-secure.com']);
  });

  test('anything pasted on its own is read as an address', () => {
    expect(domains(' 45.33.12.9 ')).toEqual(['45.33.12.9']);
    expect(domains('Evil.Top')).toEqual(['evil.top']);
  });

  test('wrong or missing slashes after http: still make a link', () => {
    expect(domains('https:\\\\evil.top/a')).toEqual(['evil.top']);
    expect(domains('https:/other.top')).toEqual(['other.top']);
  });

  test.each([
    'https://evil.top,now', 'https://evil.top，now', 'https://evil.top—verify', 'https://evil.top✅', 'evil.top✅',
  ])('text run on to the address is left off: %s', (text) => {
    expect(domains(text)).toEqual(['evil.top']);
  });

  test('run-on punctuation before an "@" does not hide the real website', () => {
    expect(domains('https://paypal.com,login—x@evil.top/a')).toEqual(['evil.top']);
  });

  test('a huge pasted blob does not freeze the check', () => {
    const started = Date.now();
    ['a'.repeat(60000), 'a.'.repeat(30000), `http://x.com/${')'.repeat(60000)}`].forEach(checkMessage);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  test('links written the way security notes "defang" them are still found', () => {
    expect(domains('hxxp://evil[.]top/login')).toEqual(['evil.top']);
    expect(domains('Open hxxps://pay-now(.)xyz/a today')).toEqual(['pay-now.xyz']);
    expect(domains('go to evil[dot]top/x')).toEqual(['evil.top']);
  });

  test('text in Chinese, Japanese or Korean typed against a link is not part of it', () => {
    expect(domains('请访问evil.top/login')).toEqual(['evil.top']);
    expect(domains('点击 https://evil.top/login请尽快')).toEqual(['evil.top']);
    expect(domains('请点击evil.top请尽快')).toEqual(['evil.top']);
  });

  test('a number-only link inside a sentence is found when it looks like an address', () => {
    expect(domains('Log in at 192.168.1.1 now')).toEqual(['192.168.1.1']);
    expect(domains('We ship version 1.2.3.4 of the app')).toEqual([]);
  });

  test('file names and everyday words are not read as links', () => {
    expect(domains('Read the README.md file, then run setup.py or build.sh')).toEqual([]);
    expect(domains('Is that you.at the door? Meet me.in the hall')).toEqual([]);
    expect(domains('see README.md/page')).toEqual(['readme.md']); // a path makes it a link
  });

  test('an empty or link-free message has no links', () => {
    expect(domains('')).toEqual([]);
    expect(domains('See you at 5 pm.')).toEqual([]);
  });
});

describe('checkMessage: warning signs on links', () => {
  const link = (text) => checkMessage(text).links[0];
  const ids = (text) => link(text).warnings.map((w) => w.id);
  const warning = (text, id) => link(text).warnings.find((w) => w.id === id);

  test('an ordinary link to a real company has no warnings', () => {
    ['https://www.paypal.com/signin', 'https://amazon.ae/orders', 'https://www.dhl.com/track?id=1', 'https://example.org/news', 'https://www.salik.ae'].forEach((url) => {
      expect(ids(url)).toEqual([]);
    });
  });

  test('a numbered address', () => {
    expect(ids('http://3232238085/')).toEqual(['ip']);
  });

  test('look-alike letters are shown in their xn-- form', () => {
    const typed = link('https://www.pаypal.com/login'); // the first "а" is Cyrillic
    expect(typed.domain).toBe('xn--pypal-4ve.com');
    expect(typed.warnings.map((w) => w.id)).toContain('lookalike');
    expect(typed.warnings.find((w) => w.id === 'lookalike').detail).toContain('xn--pypal-4ve.com');
    expect(ids('http://xn--pypal-4ve.com')).toContain('lookalike');
  });

  test('the @ trick names the site that is really opened', () => {
    const w = warning('https://www.paypal.com@evil.example/login', 'at-sign');
    expect(link('https://www.paypal.com@evil.example/login').domain).toBe('evil.example');
    expect(w.detail).toContain('evil.example');
    expect(ids('paypal.com@evil-site.com')).toContain('at-sign'); // ".example" is not a real ending, so no http-less test with it
  });

  test('link shorteners hide where they go', () => {
    expect(ids('https://bit.ly/3abc')).toEqual(['shortener']);
    expect(ids('tinyurl.com/yk2')).toEqual(['shortener']);
  });

  test('endings often used by scams', () => {
    expect(warning('http://parcel-fee.top', 'ending').title).toContain('.top');
    expect(ids('http://refund.example.xyz/a')).toEqual(['ending']);
  });

  test.each([
    ['http://paypal.account-check.com', 'PayPal'], // in front of the real domain
    ['http://paypa1-secure.top', 'PayPal'], // digit standing in for a letter
    ['http://secure-amaz0n.com', 'Amazon'],
    ['http://emirates-post.delivery-fee.com', 'Emirates Post'],
    ['http://evil.com/www.netflix.com/login', 'Netflix'], // in the path
    ['http://paypal.github.io', 'PayPal'],
    ['http://dhl-redelivery.com', 'DHL'],
    ['http://www.microsoft.com.verify-id.net', 'Microsoft'],
  ])('a brand name on someone else’s site: %s', (url, brand) => {
    const w = warning(url, 'brand');
    expect(w.title).toContain(brand);
    expect(w.detail).toContain(link(url).domain);
  });

  test('brand names are not found inside unrelated words', () => {
    ['https://pineapple-farm.com', 'https://cups.org', 'https://example.com/pineapple', 'https://news.example.com/apple-pie', 'https://purchase.com'].forEach((url) => {
      expect(ids(url)).toEqual([]);
    });
  });

  test.each([
    ['https://appleid-verify.com', 'Apple'],
    ['https://applesupport.com', 'Apple'],
    ['https://amazonprime-verify.com', 'Amazon'],
    ['https://dhlexpress-pay.com', 'DHL'],
    ['https://upsdelivery.com', 'UPS'],
    ['https://irsrefund.com', 'IRS'],
  ])('a short or everyday brand name joined to a scam word: %s', (url, brand) => {
    expect(warning(url, 'brand')?.title).toContain(brand);
  });

  test.each([
    'https://google.de', 'https://paypal.co.uk', 'https://dhl.fr', 'https://amazon.com.tr', 'https://apple.co/x',
    'https://etisalat.com', 'https://hsbc.com.hk', 'https://firebasestorage.googleapis.com/v0',
  ])('a company’s other addresses are not called someone else’s: %s', (url) => {
    expect(ids(url)).toEqual([]);
  });

  test('a link that passes you on to another website says which', () => {
    const w = warning('https://www.google.com/url?q=https%3A%2F%2Fevil-site.top%2Flogin&sa=D', 'redirect');
    expect(w.detail).toContain('evil-site.top');
    expect(ids('https://example.org/go?redirect=evil-site.top/a')).toContain('redirect');
    expect(ids('https://example.org/out/https://evil-site.top')).toContain('redirect');
  });

  test('a link that only mentions its own site, or has ordinary options, is not a redirect', () => {
    expect(ids('https://www.example.org/share?url=https://example.org/page')).toEqual([]);
    expect(ids('https://example.org/search?q=cheap+flights&page=2')).toEqual([]);
  });

  test('a brand name in the page name on a public site is not called a fake', () => {
    expect(ids('https://github.com/microsoft/vscode')).toEqual([]);
    expect(ids('https://en.wikipedia.org/wiki/PayPal')).toEqual([]);
    expect(ids('https://evil.top/paypal/login')).toContain('brand');
  });

  test('a malformed address is reported, not silently dropped', () => {
    const bad = link('Click http://[broken/login now');
    expect(bad.domain).toBeNull();
    expect(bad.warnings.map((w) => w.id)).toEqual(['unreadable']);
  });
});

describe('checkMessage: warning phrases in the text', () => {
  const ids = (text) => checkMessage(text).phrases.map((p) => p.id);

  test.each([
    ['toll', 'You have an unpaid toll of AED 4.'],
    ['toll', 'E-ZPass: outstanding balance'],
    ['parcel', 'Your PARCEL is held at the depot.'],
    ['parcel', 'We tried to deliver your package today'],
    ['account', 'Your account has been suspended.'],
    ['account', 'We have locked your bank account'],
    ['gift-card', 'Buy two Apple gift cards and send me the codes'],
    ['payment', 'Pay the fee immediately to avoid a fine.'],
    ['payment', 'Final notice: payment overdue'],
    ['payment', 'URGENT: your payment of $3 failed'],
    ['payment', 'Pay AED 20 today'],
    ['payment', 'Pay the fee now'],
    ['payment', 'Payment due today'],
    ['payment', 'Settle your balance within 24 hours'],
    ['account', 'We have suspended your Netflix membership'],
    ['account', 'Your Apple ID has been locked'],
    ['account', 'Your card has been blocked'],
    ['account', 'Your account is on hold'],
    ['account', 'Tap to unlock your account'],
  ])('%s: "%s"', (id, text) => {
    expect(ids(text)).toContain(id);
  });

  test('each phrase quotes the words found and explains why they matter', () => {
    const [p] = checkMessage('Your parcel is waiting').phrases;
    expect(p).toMatchObject({ id: 'parcel', found: 'parcel' });
    expect(p.explain.length).toBeGreaterThan(20);
  });

  test('everyday messages raise nothing, and words inside a link do not count', () => {
    expect(ids('Lunch tomorrow? I can pay.')).toEqual([]);
    expect(ids('Please come urgently, the baby is arriving')).toEqual([]);
    expect(ids('I paid the electricity bill.')).toEqual([]);
    expect(ids('https://example.com/parcel/toll/gift-card')).toEqual([]);
    expect(ids('Thanks for your payment. No need to reply immediately.')).toEqual([]);
    expect(ids('Your payment was received today.')).toEqual([]);
    expect(ids('The death toll rose overnight.')).toEqual([]);
    expect(ids('Your card limit has been raised.')).toEqual([]);
  });
});

describe('the Scam Link Checker screen', () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let el;
  let root;
  beforeEach(() => {
    window.fetch = jest.fn();
    window.open = jest.fn();
    jest.spyOn(window.XMLHttpRequest.prototype, 'open');
    el = document.createElement('div');
    document.body.appendChild(el);
    act(() => {
      root = createRoot(el);
      root.render(<ScamCheck />);
    });
  });
  afterEach(() => {
    act(() => root.unmount());
    el.remove();
    jest.restoreAllMocks();
  });

  const paste = (text) => act(() => {
    const box = el.querySelector('textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, text);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });

  test('shows each real website, the warnings, the wording and what to do instead', () => {
    paste('Your parcel is held: https://paypal.com@dhl-fee.top/pay');
    expect([...el.querySelectorAll('.sc-domain')].map((d) => d.textContent)).toEqual(['dhl-fee.top']);
    expect(el.textContent).toContain('Uses the “@” trick');
    expect(el.textContent).toContain('Unusual ending “.top”');
    expect(el.textContent).toContain('A parcel or delivery problem');
    expect(el.textContent).toContain('What to do instead');
    expect(el.textContent).toMatch(/data as of \d{4}-\d{2}-\d{2}/);
  });

  test('never opens, fetches or makes clickable anything that was pasted', () => {
    paste('http://evil-site.com/a https://bit.ly/x <img src="http://tracker.top/p.png">');
    const targets = [...el.querySelectorAll('a[href], img[src], iframe')].map((n) => n.getAttribute('href') || n.getAttribute('src'));
    targets.forEach((t) => expect(t).toMatch(/^https:\/\/(consumer\.ftc\.gov|reportfraud\.ftc\.gov|publicsuffix\.org)/));
    expect(window.fetch).not.toHaveBeenCalled();
    expect(window.open).not.toHaveBeenCalled();
    expect(window.XMLHttpRequest.prototype.open).not.toHaveBeenCalled();
  });

  test('never calls anything safe, even with no warnings', () => {
    paste('https://www.paypal.com/signin');
    expect(el.textContent).toContain('No common warning signs found. Still check with the sender another way.');
    expect(el.textContent).not.toMatch(/\bsafe\b/i);
    paste('See you on Tuesday');
    expect(el.textContent).toContain('No links found');
    expect(el.textContent).toContain('No common warning signs found. Still check with the sender another way.');
    expect(el.textContent).not.toMatch(/\bsafe\b/i);
  });

  test('does not claim to know where a shortened link ends up', () => {
    paste('https://bit.ly/3abc');
    expect(el.textContent).toContain('This link goes first to a shortener');
    expect(el.textContent).not.toContain('goes to the website');
  });

  test('"Try an example" fills the box', () => {
    act(() => [...el.querySelectorAll('button')].find((b) => b.textContent === 'Try an example').click());
    expect(el.querySelectorAll('.sc-domain').length).toBeGreaterThan(0);
  });
});
