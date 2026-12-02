import { AVAILABLE_UTILITIES, UTILITIES } from './utilities';
import { GENERAL_HELP, HELP } from './help';
import { searchUtilities } from '../utils/searchUtilities';

test('every utility has complete help content', () => {
  UTILITIES.forEach((u) => {
    const h = HELP[u.id];
    expect(h).toBeDefined();
    expect(h.summary).toBeTruthy();
    expect(h.howTo.length).toBeGreaterThan(0);
    expect(h.inputs).toBeTruthy();
    expect(h.outputs).toBeTruthy();
  });
});

test('help has no entries for unknown utilities', () => {
  const ids = new Set(UTILITIES.map((u) => u.id));
  Object.keys(HELP).forEach((id) => expect(ids.has(id)).toBe(true));
});

test('searchUtilities ranks name matches first and hides desktop-only tools in browsers', () => {
  expect(searchUtilities('base64')[0].id).toBe('base64');
  expect(searchUtilities('dns', { isElectron: false }).some((u) => u.id === 'dns-lookup')).toBe(false);
  expect(searchUtilities('dns', { isElectron: true }).some((u) => u.id === 'dns-lookup')).toBe(true);
  expect(searchUtilities('')).toHaveLength(AVAILABLE_UTILITIES.length);
  expect(AVAILABLE_UTILITIES.some((u) => u.electronOnly)).toBe(false); // tests run as a browser
});

test('the privacy statement names every exception to "nothing leaves your device"', () => {
  const text = GENERAL_HELP.privacy.join(' ');
  ['Markdown', 'Currency Converter', 'DNS Lookup', 'Backup', 'Clearing browser data'].forEach((word) => expect(text).toContain(word));
  // The old blanket claim is gone from Getting started.
  expect(GENERAL_HELP.gettingStarted.join(' ')).not.toMatch(/nothing you type, paste or open is uploaded/i);
});
