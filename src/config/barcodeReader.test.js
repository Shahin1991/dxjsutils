import { parseWifi, describeCode, formatName } from '../utilities/barcodeReader/utils/describe';
import { handoff, peekHandoff, clearHandoff } from '../utils/handoff';
import { SAMPLE } from '../utilities/boardingPass/BoardingPass';

test('Wi-Fi codes give the network, password and security, with escapes undone', () => {
  expect(parseWifi('WIFI:T:WPA;S:Home Network;P:secret;H:false;;')).toEqual({ network: 'Home Network', password: 'secret', security: 'WPA/WPA2', hidden: false });
  expect(parseWifi('WIFI:S:Caf\\;e\\:1;T:nopass;H:true;;')).toEqual({ network: 'Caf;e:1', password: '', security: 'None', hidden: true });
  expect(parseWifi('WIFI:T:SAE;S:Office;P:a\\\\b\\,c;;').password).toBe('a\\b,c');
  expect(parseWifi('WIFI:T:SAE;S:Office;P:x;;').security).toBe('WPA3');
  expect(parseWifi('WIFI:T:WEP;S:Old;P:x').security).toBe('WEP'); // no trailing ;; still reads the last field
  expect(parseWifi('WIFI:T:WPA;P:nossid;;')).toBeNull();
  expect(parseWifi('hello')).toBeNull();
});

test('codes are recognised by what they hold', () => {
  expect(describeCode('https://example.com/menu?t=4')).toEqual({ kind: 'url', href: 'https://example.com/menu?t=4', host: 'example.com' });
  expect(describeCode('https://example.com/a b').kind).toBe('text'); // spaces: not a plain link
  expect(describeCode('javascript:alert(1)').kind).toBe('text'); // eslint-disable-line no-script-url
  expect(describeCode('WIFI:S:Home;T:WPA;P:pw;;').kind).toBe('wifi');
  expect(describeCode('mailto:someone%40example.com?subject=Hi')).toEqual({ kind: 'email', address: 'someone@example.com' });
  expect(describeCode('tel:+971 4 123 4567')).toEqual({ kind: 'phone', number: '+971 4 123 4567' });
  expect(describeCode('BEGIN:VCARD\nVERSION:3.0\nFN:Test\nEND:VCARD').kind).toBe('contact');
  expect(describeCode('4006381333931').kind).toBe('text');
});

test('boarding passes are recognised, and near misses are plain text', () => {
  const d = describeCode(SAMPLE);
  expect(d.kind).toBe('boarding-pass');
  expect(d.legs).toBe(1);
  expect(d.name).toMatch(/SMITH/);
  expect(describeCode('M1 short').kind).toBe('text');
  expect(describeCode(`M9${SAMPLE.slice(2)}`).kind).toBe('text');
});

test('format names read naturally', () => {
  expect(formatName('QRCodeModel2')).toBe('QR code');
  expect(formatName('PDF417')).toBe('PDF417');
  expect(formatName('EAN13')).toBe('EAN-13');
  expect(formatName('Code128')).toBe('Code 128');
  expect(formatName('SomeNewFormat')).toBe('Some New Format'); // a later zxing version
});

test('a handoff is held for its tool until cleared, and opens that tool', () => {
  handoff('boarding-pass', { text: 'abc' });
  expect(window.location.hash).toBe('#/boarding-pass');
  expect(peekHandoff('boarding-pass')).toEqual({ text: 'abc' });
  expect(peekHandoff('boarding-pass')).toEqual({ text: 'abc' }); // peeking does not take it
  expect(peekHandoff('calculator')).toBeUndefined();
  clearHandoff('boarding-pass');
  expect(peekHandoff('boarding-pass')).toBeUndefined();
});
