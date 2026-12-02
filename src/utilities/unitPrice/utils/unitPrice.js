// Puts offers of different sizes on one footing, so the cheapest per gram, millilitre or item is clear.
import { CATEGORIES } from '../../unitConverter/utils/units';

const factor = (category, keys) => Object.fromEntries(keys.map((k) => [k, CATEGORIES[category].units[k][1]]));

// `per` is how much each unit price is stated for. Factors turn one of a unit into the base (g, ml or one item).
export const MEASURES = {
  weight: { label: 'Weight', per: 100, perLabel: 'per 100 g', units: { ...factor('mass', ['g', 'kg', 'oz', 'lb']) } },
  volume: { label: 'Volume', per: 100, perLabel: 'per 100 ml', units: { ml: 1, l: 1000, floz: CATEGORIES.volume.units.floz[1] * 1000 } },
  count: { label: 'Count', per: 1, perLabel: 'each', units: { each: 1, dozen: 12 } },
};

export const UNIT_NAMES = { g: 'g', kg: 'kg', oz: 'oz', lb: 'lb', ml: 'ml', l: 'litre', floz: 'fl oz', each: 'each', dozen: 'dozen' };

// Prices that agree to this many decimals count as the same, so "cheapest" never rests on a difference nobody can see.
const SHOWN_DECIMALS = 3;
const rounded = (n) => Number(n.toFixed(SHOWN_DECIMALS));

const toNumber = (raw) => {
  const s = String(raw ?? '').trim().replace(/,/g, '');
  return s === '' ? null : Number(s);
};
const bad = (n) => n === null || !Number.isFinite(n);

function priceOne(measure, o) {
  const price = toNumber(o.price);
  const size = toNumber(o.size);
  if (price === null && size === null) return { status: 'empty' };
  if (bad(price) || price < 0) return { error: 'Enter the price as a number.' };
  if (bad(size) || size <= 0) return { error: 'Enter the size as a number above 0.' };
  const base = measure.units[o.unit];
  if (!base) return { error: 'That unit does not match the kind of comparison. Pick another unit.' };
  const packs = toNumber(o.packs ?? '1') ?? 1;
  if (bad(packs) || packs <= 0) return { error: 'Packs must be a number above 0.' };
  const off = toNumber(o.percentOff) ?? 0;
  if (bad(off) || off < 0 || off >= 100) return { error: 'The percentage off must be from 0 to under 100.' };
  const paid = price * (1 - off / 100);
  const amount = size * base * packs * (o.bogo ? 2 : 1);
  return { unitPrice: (paid / amount) * measure.per };
}

// offers: [{ name, price, size, unit, packs, percentOff, bogo }] -> { perLabel, rows }
export function compareOffers(measureId, offers) {
  const measure = MEASURES[measureId];
  const rows = offers.map((o) => priceOne(measure, o));
  const valid = rows.filter((r) => r.unitPrice !== undefined);
  if (valid.length) {
    const best = Math.min(...valid.map((r) => rounded(r.unitPrice)));
    const bestExact = Math.min(...valid.filter((r) => rounded(r.unitPrice) === best).map((r) => r.unitPrice));
    const others = valid.filter((r) => rounded(r.unitPrice) !== best);
    const next = others.length ? Math.min(...others.map((r) => r.unitPrice)) : null;
    valid.forEach((r) => {
      r.cheapest = rounded(r.unitPrice) === best;
      if (r.cheapest) r.cheaperThanNextBy = next !== null ? (1 - bestExact / next) * 100 : valid.length > 1 ? 0 : null;
      else r.dearerBy = (r.unitPrice / bestExact - 1) * 100;
    });
  }
  return { perLabel: measure.perLabel, rows };
}
