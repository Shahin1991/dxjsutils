import { UNARY, CONSTANTS, fmt, factorial } from './scientific';

test('trig respects degree and radian mode and cleans float noise', () => {
  expect(fmt(UNARY.sin(30, true))).toBe('0.5');
  expect(fmt(UNARY.sin(180, true))).toBe('0');
  expect(fmt(UNARY.cos(90, true))).toBe('0');
  expect(fmt(UNARY.cos(Math.PI, false))).toBe('-1');
  expect(fmt(UNARY.tan(45, true))).toBe('1');
  expect(fmt(UNARY.tan(90, true))).toBe('Error');
  expect(fmt(UNARY.asin(1, true))).toBe('90');
  expect(fmt(UNARY.atan(1, false))).toBe('0.785398163397');
});

test('logs, roots, powers and domain errors', () => {
  expect(fmt(UNARY.log(1000))).toBe('3');
  expect(fmt(UNARY.ln(CONSTANTS.e))).toBe('1');
  expect(fmt(UNARY.ln(0))).toBe('Error');
  expect(fmt(UNARY.sqrt(-4))).toBe('Error');
  expect(fmt(UNARY.cbrt(-27))).toBe('-3');
  expect(fmt(UNARY.pow10(3))).toBe('1000');
  expect(fmt(UNARY.sq(12))).toBe('144');
  expect(fmt(UNARY.inv(0))).toBe('Error');
  expect(fmt(UNARY.inv(4))).toBe('0.25');
  expect(fmt(UNARY.asin(2, true))).toBe('Error');
});

test('factorial accepts only whole numbers 0..170', () => {
  expect(factorial(0)).toBe(1);
  expect(factorial(5)).toBe(120);
  expect(factorial(2.5)).toBeNaN();
  expect(factorial(-1)).toBeNaN();
  expect(factorial(171)).toBeNaN();
});
