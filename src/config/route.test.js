import { parseLocation, urlFor } from '../utils/route';

const isTool = (id) => id === 'json-viewer' || id === 'base64';
const at = (pathname, hash = '') => ({ pathname, hash, search: '' });

describe('website routing (paths)', () => {
  test.each([
    ['/json-viewer', '', { view: 'utility', id: 'json-viewer' }],
    ['/', '#/json-viewer', { view: 'utility', id: 'json-viewer' }],
    ['/json-viewer', '#/base64', { view: 'utility', id: 'base64' }],
    ['/json-viewer', '#/help', { view: 'help', id: null }],
    ['/', '', { view: 'home', id: null }],
    ['/nope', '', { view: 'home', id: null }],
    ['/how-it-works', '', { view: 'how-it-works', id: null }],
  ])('%s%s', (path, hash, expected) => {
    expect(parseLocation(isTool, at(path, hash), true)).toEqual(expected);
  });

  test('builds clean URLs', () => {
    expect(urlFor({ view: 'utility', id: 'base64' }, at('/'), true)).toBe('/base64');
    expect(urlFor({ view: 'help' }, at('/base64'), true)).toBe('/#/help');
    expect(urlFor({ view: 'home' }, at('/base64'), true)).toBe('/');
  });
});

describe('desktop routing (hash)', () => {
  test('ignores the path', () => {
    expect(parseLocation(isTool, at('/json-viewer'), false).view).toBe('home');
  });
  test('builds hash URLs', () => {
    expect(urlFor({ view: 'utility', id: 'base64' }, at('/build/index.html'), false)).toBe('#/base64');
    expect(urlFor({ view: 'home' }, at('/build/index.html'), false)).toBe('/build/index.html');
  });
});
