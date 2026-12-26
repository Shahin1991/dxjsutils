import { detectFiles, detectText, isTextFile } from '../utils/detect';
import { TextDecoder } from 'util';
import { UTILITIES } from './utilities';

globalThis.TextDecoder = globalThis.TextDecoder || TextDecoder; // jsdom has none

const first = (t) => detectText(t)?.tools[0];
const BCBP = 'M1SMITH/JOHN MR       EABC123 DXBLHRXX 0001 290Y034A0047 130>6080';

describe('recognising pasted text', () => {
  test.each([
    ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc-_1', 'jwt-decoder'],
    ['Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc', 'jwt-decoder'],
    ["curl -X POST 'https://api.example.com' -d '{}'", 'curl-decoder'],
    ['{"a": [1, 2]}', 'json-viewer'],
    ['METAR OMDB 231200Z 31010KT CAVOK 25/12 Q1016', 'metar-decoder'],
    [BCBP, 'boarding-pass'],
    ['AE07 0331 2345 6789 0123 456', 'card-validator'],
    ['4111 1111 1111 1111', 'card-validator'],
    ['1766500000', 'unix-timestamp'],
    ['1766500000000', 'unix-timestamp'],
    ['#ffc72c', 'color-converter'],
    ['rgb(255, 199, 44)', 'color-converter'],
    ['10.0.0.0/24', 'cidr-calculator'],
    ['192.168.1.1', 'cidr-calculator'],
    ['*/15 9-17 * * MON-FRI', 'cron-parser'],
    ['https://example.com/a?b=c%20d', 'scam-check'],
    ['Your parcel is held. Pay at https://dhl.example.top/x now', 'scam-check'],
    ['<a><b>1</b></a>', 'code-formatter'],
    ['SELECT id FROM users WHERE id = 1', 'code-formatter'],
    ['SGVsbG8sIHdvcmxkIQ==', 'base64'],
    ['hello%20world%21', 'url-tools'],
    ['name,age\nAda,36\nLinus,54', 'csv-viewer'],
    ['name: app\nports:\n  - 80\n  - 443', 'json-converter'],
  ])('%s', (text, id) => expect(first(text)?.id).toBe(id));

  // These are searches or ordinary words, so Home must leave them in the search box.
  test.each(['', '   ', 'pdf', 'calculator', 'unit converter', 'passwordless', 'documentation', '2026', '{not json', '999.1.1.1', '1234 5678 9012 3456', '#hashtag', 'how do I merge a pdf?'])(
    'leaves "%s" alone', (text) => expect(detectText(text)).toBeNull());

  test('prose with commas is text, not a table', () => {
    expect(detectText('Dear Sam, thank you\nKind regards, Alex').what).toBe('text');
  });

  test('Paste on purpose always offers something, even for one word', () => {
    expect(detectText('hello', { always: true }).tools.length).toBeGreaterThan(0);
  });

  test('personal numbers travel as one-time payloads, not saved drafts', () => {
    ['AE07 0331 2345 6789 0123 456', '4111111111111111', BCBP].forEach((t) => {
      expect(first(t).seed).toBeUndefined();
      expect(first(t).offer).toBeDefined();
    });
  });
});

describe('recognising files', () => {
  const file = (name, type = '') => new File(['x'], name, { type });
  test.each([
    ['a.pdf', 'pdf-tools'], ['a.JPG', 'image-tools'], ['a.csv', 'csv-viewer'], ['a.xlsx', 'spreadsheet-viewer'],
    ['a.dxenc', 'file-encryption'], ['tool-hangar-backup-2026-01-01.json', 'backup-restore'], ['dxjsutils-backup-2026-01-01.json', 'backup-restore'], ['a.bin', 'file-encryption'],
  ])('%s', (name, id) => expect(detectFiles([file(name)]).tools[0].id).toBe(id));

  test('several files never go to a tool that takes one', () => {
    const ids = detectFiles([file('a.pdf'), file('b.pdf')]).tools.map((t) => t.id);
    expect(ids).toContain('pdf-tools');
    expect(ids).not.toContain('pdf-sign');
  });

  test('a backup is not mistaken for ordinary JSON', () => {
    expect(isTextFile(file('data.json'))).toBe(true);
    expect(isTextFile(file('tool-hangar-backup-2026-01-01.json'))).toBe(false);
    expect(isTextFile(file('dxjsutils-backup-2026-01-01.json'))).toBe(false);
  });
});

test('every suggested tool exists and works on the website', () => {
  const web = new Set(UTILITIES.filter((u) => !u.electronOnly).map((u) => u.id));
  const texts = ['{"a":1}', '[{"a":1}]', 'a,b\n1,2', 'a: 1\nb: 2', 'https://x.com', '<a></a>', 'x'.repeat(90)];
  const files = ['a.pdf', 'a.png', 'a.csv', 'a.xlsx', 'a.bin'].map((n) => detectFiles([new File([''], n)]));
  [...texts.map((t) => detectText(t)), ...files].forEach((d) => d.tools.forEach((t) => expect(web).toContain(t.id)));
});
