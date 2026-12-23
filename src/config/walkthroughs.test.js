import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TextDecoder, TextEncoder } from 'util';
import HmacSHA256 from 'crypto-js/hmac-sha256';
import SHA256 from 'crypto-js/sha256';
import { UTILITIES } from './utilities';
import { WALKTHROUGHS } from './walkthroughs';
import { Base64Tool } from '../utilities/base64/Base64Tool';
import { CardValidator } from '../utilities/cardValidator/CardValidator';
import { CidrCalculator } from '../utilities/cidrCalculator/CidrCalculator';
import { NumberSystemConverter } from '../utilities/numberSystemConverter/NumberSystemConverter';
import { JwtDecoder } from '../utilities/jwtDecoder/JwtDecoder';
import { CronParser } from '../utilities/cronParser/CronParser';
import { HashGenerator } from '../utilities/hashGenerator/HashGenerator';
import { HmacGenerator } from '../utilities/hmacGenerator/HmacGenerator';
import { UaeGratuity } from '../utilities/uaeGratuity/UaeGratuity';
import { FinanceCalculator } from '../utilities/financeCalculator/FinanceCalculator';
import { MetarDecoder } from '../utilities/metarDecoder/MetarDecoder';
import { BoardingPass } from '../utilities/boardingPass/BoardingPass';
import { HijriPrayer } from '../utilities/hijriPrayer/HijriPrayer';
import { base64Steps } from '../utilities/base64/utils/walkthrough';
import { cardSteps, ibanSteps } from '../utilities/cardValidator/utils/walkthrough';
import { cidrSteps } from '../utilities/cidrCalculator/utils/walkthrough';
import { numberSteps } from '../utilities/numberSystemConverter/utils/walkthrough';
import { jwtSteps } from '../utilities/jwtDecoder/utils/walkthrough';
import { cronSteps } from '../utilities/cronParser/utils/walkthrough';
import { hashSteps } from '../utilities/hashGenerator/utils/walkthrough';
import { hmacSteps } from '../utilities/hmacGenerator/utils/walkthrough';
import { gratuitySteps } from '../utilities/uaeGratuity/utils/walkthrough';
import { calculateGratuity, formatAed } from '../utilities/uaeGratuity/utils/gratuity';
import { loanSteps } from '../utilities/financeCalculator/utils/walkthrough';
import { CALCULATORS, defaultValues, formatValue, runCalculator } from '../utilities/financeCalculator/utils/calculators';
import { metarSteps } from '../utilities/metarDecoder/utils/walkthrough';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.TextDecoder = globalThis.TextDecoder || TextDecoder; // jsdom has neither
globalThis.TextEncoder = globalThis.TextEncoder || TextEncoder;

// These need an action first, so encryptionWalkthrough.test.js and importWalkthrough.test.js open them.
const AFTER_ACTION = ['text-encryption', 'file-encryption', 'expense-manager'];
const TOOLS = {
  base64: Base64Tool, 'card-validator': CardValidator, 'cidr-calculator': CidrCalculator, 'number-system-converter': NumberSystemConverter,
  'jwt-decoder': JwtDecoder, 'cron-parser': CronParser, 'hash-generator': HashGenerator, 'hmac-generator': HmacGenerator,
  'uae-gratuity': UaeGratuity, 'finance-calculator': FinanceCalculator, 'metar-decoder': MetarDecoder, 'boarding-pass': BoardingPass,
  'hijri-prayer-times': HijriPrayer,
};
const last = (steps) => steps[steps.length - 1];

test('the tools marked as having a walkthrough are real tools, and all are covered here', () => {
  const ids = UTILITIES.map((u) => u.id);
  WALKTHROUGHS.forEach((id) => expect(ids).toContain(id));
  expect([...Object.keys(TOOLS), ...AFTER_ACTION].sort()).toEqual([...WALKTHROUGHS].sort());
});

test.each(Object.keys(TOOLS))('%s shows its steps on the sample input', (id) => {
  const el = document.createElement('div');
  document.body.appendChild(el);
  act(() => createRoot(el).render(React.createElement(TOOLS[id])));
  const buttons = [...el.querySelectorAll('.walk-open')];
  expect(buttons.length).toBeGreaterThan(0);
  buttons.forEach((b) => act(() => b.click()));
  el.querySelectorAll('.walk-panel').forEach((p) => {
    expect(p.textContent).toContain('Step 1 of');
    act(() => [...p.querySelectorAll('button')].find((b) => b.textContent === 'Show all').click());
    expect(p.querySelectorAll('.walk-step').length).toBeGreaterThan(2);
    expect(p.textContent).not.toMatch(/undefined|NaN/);
  });
});

// Each walkthrough must end at the same answer the tool gives, or it teaches something false.
describe('the steps reach the right answer', () => {
  test.each(['a', 'ab', 'abc', 'Hello, world! مرحبا'])('Base64 of "%s", both ways', (text) => {
    const encoded = Buffer.from(text, 'utf8').toString('base64');
    const steps = base64Steps('encode', text);
    expect(last(steps).value).toBe(encoded);
    expect(steps[4].value).toBe(encoded.slice(-4));
    const letters = steps[3].rows.map((r) => r[2]).join('');
    expect(encoded.startsWith(letters)).toBe(true);
    expect(last(base64Steps('decode', encoded)).value).toBe(text);
  });

  test('cards and IBANs, right and wrong', () => {
    expect(last(cardSteps('4111 1111 1111 1111')).tone).toBe('ok');
    expect(cardSteps('4111 1111 1111 1111')[2].value).toMatch(/= 30$/);
    expect(last(cardSteps('4111 1111 1111 1112')).tone).toBe('err');
    expect(last(ibanSteps('AE07 0331 2345 6789 0123 456')).value).toBe('Left over: 1');
    expect(last(ibanSteps('AE08 0331 2345 6789 0123 456')).tone).toBe('err');
    expect(cardSteps('abc')).toBeNull();
  });

  test('networks, including the two special sizes', () => {
    expect(last(cidrSteps('192.168.5.77/26')).value).toContain('192.168.5.65 to 192.168.5.126');
    expect(last(cidrSteps('10.0.0.1/32')).value).toBe('Usable: 1');
    expect(last(cidrSteps('10.0.0.0/31')).value).toBe('Usable: 2');
  });

  test('numbers from any base, and negative ones', () => {
    expect(last(numberSteps('255', 10)).value).toBe('11111111');
    expect(last(numberSteps('ff', 16)).value).toBe('11111111');
    expect(last(numberSteps('11111010', 2)).value).toBe('FA');
    expect(last(numberSteps('-5', 10)).value).toBe('-101');
    expect(last(numberSteps('0', 10)).value).toBe('0');
    const leftovers = numberSteps('200', 10)[2].rows.map((r) => r[2].replace('leaves ', '')).reverse().join('');
    expect(leftovers).toBe((200).toString(2));
  });

  test('hash blocks around the padding boundary', () => {
    expect(hashSteps('x'.repeat(55))[1].rows[4][1]).toBe('64 bytes = 1 block');
    expect(hashSteps('x'.repeat(56))[1].rows[4][1]).toBe('128 bytes = 2 blocks');
    expect(hashSteps('hi')[3].value).toBe(SHA256('hi').toString());
  });

  test.each([['short', 'key'], ['long', 'k'.repeat(100)], ['not ascii', 'مفتاح'], ['empty', '']])('HMAC by hand matches the library: %s key', (_n, key) => {
    expect(hmacSteps('message', key, false)[3].value).toBe(HmacSHA256('message', key).toString());
  });

  test('cron finds the next run and explains the either-day rule', () => {
    expect(last(cronSteps('30 9 * * *', new Date(2026, 0, 1, 10, 0))).value).toMatch(/2 January 2026.*09:30/);
    expect(cronSteps('0 0 13 * FRI')[6].text).toMatch(/either one/);
  });

  test.each([
    [{ start: '2018-01-01', lastDay: '2026-06-30', basic: '10000', dayBasis: 'month30' }],
    [{ start: '1980-01-01', lastDay: '2026-06-30', basic: '10000', dayBasis: 'year365' }],
    [{ start: '2026-01-01', lastDay: '2026-06-30', basic: '10000', dayBasis: 'month30' }],
  ])('gratuity ends at the calculated amount', (inputs) => {
    expect(last(gratuitySteps(inputs)).value).toContain(formatAed(calculateGratuity(inputs).amount));
  });

  test('the loan payment matches the calculator', () => {
    const loan = CALCULATORS.find((c) => c.id === 'loan');
    const v = defaultValues(loan);
    expect(loanSteps(v)[1].value).toContain(formatValue(runCalculator(loan, v).rows[0].value, 'money'));
    expect(loanSteps({ ...v, rate: '0' })[1].value).toContain('÷ 300');
  });

  test('tokens: expired, unsigned and without times', () => {
    const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    expect(jwtSteps(`${part({ alg: 'HS256' })}.${part({ exp: 1 })}.x`)[3].text).toContain('has expired');
    expect(last(jwtSteps(`${part({ alg: 'none' })}.${part({})}.`)).text).toContain('not signed');
  });

  test('weather: each group is explained, and split visibility stays together', () => {
    const titles = metarSteps('METAR KJFK 170551Z 21016G24KT 1 1/2SM -TSRA BKN008 22/21 A2981 RMK AO2').map((s) => s.title);
    expect(titles).toEqual(expect.arrayContaining(['21016G24KT', '1 1/2SM', '-TSRA', 'BKN008', '22/21', 'A2981']));
    expect(titles.join(' ')).not.toContain('AO2');
  });
});
