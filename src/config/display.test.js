import fs from 'fs';
import path from 'path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DisplayMenu } from '../components/DisplayMenu';
import { readChoice, useDisplaySetting } from '../utils/display';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// A device whose settings the test can change.
let device;
beforeEach(() => {
  localStorage.clear();
  device = {};
  window.matchMedia = (query) => {
    device[query] = device[query] || { matches: false, listeners: new Set() };
    const d = device[query];
    return {
      get matches() { return d.matches; },
      addEventListener: (_e, fn) => d.listeners.add(fn),
      removeEventListener: (_e, fn) => d.listeners.delete(fn),
    };
  };
});
const setDevice = (query, matches) => act(() => {
  device[query].matches = matches;
  device[query].listeners.forEach((fn) => fn());
});

function mount() {
  const seen = {};
  const App = () => {
    seen.theme = useDisplaySetting('theme');
    seen.contrast = useDisplaySetting('contrast');
    return React.createElement(DisplayMenu, seen);
  };
  const el = document.createElement('div');
  document.body.appendChild(el);
  act(() => createRoot(el).render(React.createElement(App)));
  return { el, seen };
}

test('follows the device until a choice is made, and again after going back to System', () => {
  const { el, seen } = mount();
  expect([seen.theme.value, seen.contrast.value]).toEqual(['dark', 'normal']);
  setDevice('(prefers-color-scheme: light)', true);
  setDevice('(prefers-contrast: more)', true);
  expect([seen.theme.value, seen.contrast.value]).toEqual(['light', 'high']);

  act(() => el.querySelector('button').click());
  const pick = (name, value) => act(() => el.querySelector(`input[name=${name}][value=${value}]`).click());
  pick('display-theme', 'dark');
  pick('display-contrast', 'normal');
  expect([seen.theme.value, seen.contrast.value]).toEqual(['dark', 'normal']);
  expect([localStorage.getItem('theme'), localStorage.getItem('contrast')]).toEqual(['dark', 'normal']);

  pick('display-theme', 'system');
  expect(seen.theme.value).toBe('light');
  expect(localStorage.getItem('theme')).toBeNull();
});

test('keeps a theme saved by the old switch and ignores unknown values', () => {
  localStorage.setItem('theme', 'light');
  localStorage.setItem('contrast', 'purple');
  expect(readChoice('theme')).toBe('light');
  expect(readChoice('contrast')).toBe('system');
});

test('Escape closes the menu and returns focus to its button', () => {
  const { el } = mount();
  const button = el.querySelector('button');
  act(() => button.click());
  expect(el.querySelector('.display-panel').contains(document.activeElement)).toBe(true);
  act(() => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(el.querySelector('.display-panel')).toBeNull();
  expect(document.activeElement).toBe(button);
});

describe('high contrast colors', () => {
  const css = fs.readFileSync(path.join(__dirname, '../styles/global.css'), 'utf8');
  const varsOf = (selector) => {
    const start = css.indexOf(`${selector} {`);
    if (start < 0) throw new Error(`No ${selector}`);
    return Object.fromEntries([...css.slice(start, css.indexOf('}', start)).matchAll(/(--[\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
  };
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const surfaces = ['--bg-primary', '--bg-secondary', '--bg-tertiary', '--bg-card', '--bg-input', '--bg-stat', '--bg-stat-hover', '--bg-table', '--bg-table-hover', '--bg-ongoing', '--bg-ongoing-hover'];
  const text = ['--text-primary', '--text-secondary', '--text-muted', '--color-primary', '--color-secondary', '--color-accent', '--color-success', '--color-error', '--color-warning'];

  test.each(['dark', 'light'])('%s: text is 7:1 or better and borders 3:1 or better on every surface', (theme) => {
    const v = { ...varsOf(`.app-shell.${theme}`), ...varsOf(`.app-shell.${theme}.high-contrast`) };
    const low = [];
    surfaces.forEach((s) => {
      text.forEach((t) => { if (ratio(v[t], v[s]) < 7) low.push(`${t} on ${s}: ${ratio(v[t], v[s]).toFixed(2)}`); });
      ['--border-color', '--border-color-light'].forEach((b) => { if (ratio(v[b], v[s]) < 3) low.push(`${b} on ${s}`); });
    });
    expect(low).toEqual([]);
    expect(ratio(v['--on-primary'], v['--color-primary'])).toBeGreaterThanOrEqual(7);
  });
});
