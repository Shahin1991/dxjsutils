import { compileFunction, derivativeText, sample, toPath, findRoots, niceStep, ticks, zoom, pan, fitY } from './graph';

test('compiles plain, y= and f(x)= forms, with implicit multiplication', () => {
  expect(compileFunction('x^2 - 3').fn(2)).toBe(1);
  expect(compileFunction('y = 2x + 1').fn(3)).toBe(7);
  expect(compileFunction('f(x) = sqrt(x)').fn(9)).toBe(3);
  expect(compileFunction('sin(pi*x)').fn(0.5)).toBeCloseTo(1, 10);
  expect(compileFunction('').empty).toBe(true);
});

test('gives friendly errors and refuses anything that is not a function of x', () => {
  expect(compileFunction('x +').error).toMatch(/Could not read/);
  expect(compileFunction('foo(x)').error).toMatch(/Unknown function "foo"/);
  expect(compileFunction('x + zed').error).toMatch(/Unknown name "zed"/);
  expect(compileFunction('[1,2]').error).toBeTruthy();
  expect(compileFunction('import("x")').error).toBeTruthy();
  expect(compileFunction('x'.repeat(300)).error).toMatch(/Too long/);
});

test('undefined values become gaps, not exceptions', () => {
  const { fn } = compileFunction('sqrt(x)');
  expect(fn(-1)).toBeNaN();
  expect(compileFunction('1/x').fn(0)).toBeNaN();
});

test('derivative of an expression', () => {
  expect(derivativeText(compileFunction('x^2').node).text.replace(/\s/g, '')).toBe('2*x');
  expect(derivativeText(compileFunction('sin(2x)').node).text).toMatch(/cos/);
});

test('roots: finds crossings, ignores asymptotes', () => {
  expect(findRoots(compileFunction('x^2 - 4').fn, -10, 10)).toEqual([-2, 2]);
  expect(findRoots(compileFunction('sin(x)').fn, -4, 4)).toEqual([-3.1415927, 0, 3.1415927].map((v) => expect.closeTo(v, 5)));
  expect(findRoots(compileFunction('1/x').fn, -5, 5)).toEqual([]);
  expect(findRoots(compileFunction('x^2 + 1').fn, -5, 5)).toEqual([]);
});

test('paths break at asymptotes and gaps', () => {
  const view = { xmin: -5, xmax: 5, ymin: -5, ymax: 5 };
  const d = toPath(sample(compileFunction('tan(x)').fn, -5, 5, 400), view, 600, 400);
  expect((d.match(/M/g) || []).length).toBeGreaterThan(2);
  expect(toPath(sample(compileFunction('sqrt(x)').fn, -5, 5, 100), view, 600, 400).startsWith('M')).toBe(true);
  expect(toPath([{ x: 0, y: NaN }], view, 600, 400)).toBe('');
});

test('ticks, zoom, pan and fit', () => {
  expect(niceStep(20)).toBe(2);
  expect(ticks(-10, 10)).toContain(0);
  const v = { xmin: -10, xmax: 10, ymin: -10, ymax: 10 };
  expect(zoom(v, 0.5)).toEqual({ xmin: -5, xmax: 5, ymin: -5, ymax: 5 });
  expect(pan(v, 0.25, 0)).toEqual({ xmin: -5, xmax: 15, ymin: -10, ymax: 10 });
  const fit = fitY([sample(compileFunction('x^2').fn, -3, 3, 100)]);
  expect(fit.ymin).toBeLessThan(0.1);
  expect(fit.ymax).toBeGreaterThan(8);
});
