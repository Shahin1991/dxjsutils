import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { UnitPrice } from '../utilities/unitPrice/UnitPrice';
import { compareOffers } from '../utilities/unitPrice/utils/unitPrice';

const offer = (over) => ({ name: '', price: '', size: '', unit: 'g', packs: '1', percentOff: '', bogo: false, ...over });
const unitPrices = (measure, offers) => compareOffers(measure, offers).rows.map((r) => r.unitPrice);

describe('compareOffers', () => {
  test('puts different pack sizes on the same footing, per 100 g', () => {
    // 500 g for 2.50 is 0.50 per 100 g; 1.2 kg for 5.40 is 0.45 per 100 g.
    const { rows, perLabel } = compareOffers('weight', [offer({ price: '2.50', size: '500' }), offer({ price: '5.40', size: '1.2', unit: 'kg' })]);
    expect(perLabel).toBe('per 100 g');
    expect(rows[0].unitPrice).toBeCloseTo(0.5, 9);
    expect(rows[1].unitPrice).toBeCloseTo(0.45, 9);
    expect(rows.map((r) => r.cheapest)).toEqual([false, true]);
  });

  test('knows pounds and ounces, litres and fluid ounces', () => {
    // 1 lb = 453.59 g, so 2.00 for 1 lb is 0.4409 per 100 g
    expect(unitPrices('weight', [offer({ price: '2', size: '1', unit: 'lb' })])[0]).toBeCloseTo(0.4409, 4);
    // 1 litre for 3 is 0.30 per 100 ml
    expect(unitPrices('volume', [offer({ price: '3', size: '1', unit: 'l' })])[0]).toBeCloseTo(0.3, 6);
    expect(compareOffers('volume', []).perLabel).toBe('per 100 ml');
  });

  test('counts items, with a dozen being twelve', () => {
    expect(unitPrices('count', [offer({ price: '6', size: '1', unit: 'dozen' }), offer({ price: '3.5', size: '6', unit: 'each' })])).toEqual([0.5, 3.5 / 6]);
  });

  test('"3 for 10" is a price for several packs', () => {
    // 3 packs of 200 g for 10 is 600 g: 1.6667 per 100 g
    expect(unitPrices('weight', [offer({ price: '10', size: '200', packs: '3' })])[0]).toBeCloseTo(1.6667, 4);
  });

  test('percentage off lowers the price, buy one get one free doubles the amount', () => {
    expect(unitPrices('weight', [offer({ price: '4', size: '100', percentOff: '25' })])).toEqual([3]);
    expect(unitPrices('weight', [offer({ price: '4', size: '100', bogo: true })])).toEqual([2]);
  });

  test('says how much cheaper the best deal is than the next, and how much more the others cost', () => {
    const { rows } = compareOffers('weight', [
      offer({ price: '1', size: '100' }), // 1.00
      offer({ price: '1.5', size: '100' }), // 1.50
      offer({ price: '2', size: '100' }), // 2.00
    ]);
    expect(rows[0].cheaperThanNextBy).toBeCloseTo(33.33, 1);
    expect(rows[1].dearerBy).toBeCloseTo(50, 6);
    expect(rows[2].dearerBy).toBeCloseTo(100, 6);
  });

  test('offers that tie once rounded are both called cheapest', () => {
    const { rows } = compareOffers('weight', [offer({ price: '1', size: '100' }), offer({ price: '1.0004', size: '100' })]);
    expect(rows.map((r) => r.cheapest)).toEqual([true, true]);
    expect(rows[0].cheaperThanNextBy).toBe(0);
  });

  test('blank rows are skipped, and bad numbers get a plain message on their own row', () => {
    const { rows } = compareOffers('weight', [offer({}), offer({ price: '2', size: '0' }), offer({ price: 'abc', size: '5' }), offer({ price: '2', size: '100', percentOff: '120' }), offer({ price: '2', size: '100' })]);
    expect(rows[0].status).toBe('empty');
    expect(rows[1].error).toMatch(/size/i);
    expect(rows[2].error).toMatch(/price/i);
    expect(rows[3].error).toMatch(/percentage/i);
    expect(rows[4].cheapest).toBe(true); // the one valid row is compared only with valid rows
  });

  test('a unit from the wrong kind of measure is reported, not guessed', () => {
    expect(compareOffers('weight', [offer({ price: '2', size: '1', unit: 'l' })]).rows[0].error).toMatch(/unit/i);
  });
});

describe('the Unit Price Comparer screen', () => {
  let root;
  let el;
  beforeEach(() => {
    el = document.createElement('div');
    document.body.appendChild(el);
    act(() => {
      root = createRoot(el);
      root.render(<UnitPrice />);
    });
  });
  afterEach(() => {
    act(() => root.unmount());
    el.remove();
  });

  const type = (input, value) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const row = (i) => el.querySelectorAll('.up-row')[i];
  const field = (i, name) => row(i).querySelector(`[data-field="${name}"]`);

  test('shows the cheapest offer and by how much', () => {
    type(field(0, 'price'), '2.50');
    type(field(0, 'size'), '500');
    type(field(1, 'price'), '5.40');
    type(field(1, 'size'), '1200');
    expect(row(1).textContent).toContain('0.45');
    expect(row(1).textContent).toMatch(/Cheapest/);
    expect(row(0).textContent).toMatch(/11% more/);
  });

  test('rows can be added and removed', () => {
    const before = el.querySelectorAll('.up-row').length;
    act(() => [...el.querySelectorAll('button')].find((b) => b.textContent.includes('Add another')).click());
    expect(el.querySelectorAll('.up-row').length).toBe(before + 1);
    act(() => row(0).querySelector('button[aria-label^="Remove"]').click());
    expect(el.querySelectorAll('.up-row').length).toBe(before);
  });

  test('reminds you to use one currency', () => {
    expect(el.textContent).toMatch(/same currency/i);
  });
});
