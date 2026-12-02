// Colours and fonts offered for signatures and added text.

export const INK_COLORS = [
  ['Blue', '#0b1f5c'], ['Black', '#000000'], ['Red', '#b00020'], ['Green', '#0a6b2d'], ['Purple', '#5b2a86'], ['Grey', '#555555'],
];

// Signature fonts: the bundled ones above, plus installed system fonts (shown only if the device
// has them). `cursive` / `serif` entries are always there as a fallback.
// Bundled open-licence (SIL OFL) fonts from @fontsource, so they look the same on every device.
export const BUNDLED_FONTS = [
  { id: 'dancing-script', label: 'Dancing Script', family: 'Dancing Script', always: true },
  { id: 'great-vibes', label: 'Great Vibes', family: 'Great Vibes', always: true },
  { id: 'allura', label: 'Allura', family: 'Allura', always: true },
  { id: 'sacramento', label: 'Sacramento', family: 'Sacramento', always: true },
  { id: 'saint-delafield', label: 'Mrs Saint Delafield', family: 'Mrs Saint Delafield', always: true },
  { id: 'homemade-apple', label: 'Homemade Apple', family: 'Homemade Apple', always: true },
  { id: 'caveat', label: 'Caveat', family: 'Caveat', always: true },
  { id: 'reenie', label: 'Reenie Beanie', family: 'Reenie Beanie', always: true },
];

export const SIGNATURE_FONTS = [
  ...BUNDLED_FONTS,
  { id: 'segoe-script', label: 'Segoe Script', family: 'Segoe Script' },
  { id: 'snell', label: 'Snell Roundhand', family: 'Snell Roundhand' },
  { id: 'brush', label: 'Brush Script', family: 'Brush Script MT' },
  { id: 'lucida', label: 'Lucida Handwriting', family: 'Lucida Handwriting' },
  { id: 'zapfino', label: 'Zapfino', family: 'Zapfino' },
  { id: 'chancery', label: 'Apple Chancery', family: 'Apple Chancery' },
  { id: 'savoye', label: 'Savoye', family: 'Savoye LET' },
  { id: 'bradley', label: 'Bradley Hand', family: 'Bradley Hand' },
  { id: 'noteworthy', label: 'Noteworthy', family: 'Noteworthy' },
  { id: 'ink-free', label: 'Ink Free', family: 'Ink Free' },
  { id: 'segoe-print', label: 'Segoe Print', family: 'Segoe Print' },
  { id: 'corsiva', label: 'Monotype Corsiva', family: 'Monotype Corsiva' },
  { id: 'mistral', label: 'Mistral', family: 'Mistral' },
  { id: 'serif-italic', label: 'Serif italic', family: 'Georgia, "Times New Roman", serif', italic: true, always: true },
  { id: 'cursive', label: 'Handwriting (default)', family: 'cursive', always: true },
];

export function fontCss(font, px) {
  return `${font.italic ? 'italic ' : ''}${px}px ${font.family.includes(',') || font.family === 'cursive' ? font.family : `"${font.family}", cursive`}`;
}

let probe;
function hasFont(family) {
  probe = probe || document.createElement('canvas').getContext('2d');
  const text = 'mmmmmmmmmmlliWW@#';
  const width = (stack) => { probe.font = `48px ${stack}`; return probe.measureText(text).width; };
  return ['monospace', 'serif', 'sans-serif'].some((base) => width(`"${family}", ${base}`) !== width(base));
}
// Make sure a font is ready before it is drawn on a canvas.
export async function loadFont(font, text = 'Aa') {
  try { await document.fonts.load(fontCss(font, 96), text); } catch (e) { /* falls back to the next font in the stack */ }
}

export const installedSignatureFonts = () => SIGNATURE_FONTS.filter((f) => f.always || hasFont(f.family));

// Fonts the PDF itself carries, for added text (no embedding needed).
export const TEXT_FONTS = [
  { id: 'sans', label: 'Sans (Helvetica)', css: 'Helvetica, Arial, sans-serif', std: 'Helvetica' },
  { id: 'serif', label: 'Serif (Times)', css: '"Times New Roman", Times, serif', std: 'TimesRoman' },
  { id: 'mono', label: 'Mono (Courier)', css: '"Courier New", Courier, monospace', std: 'Courier' },
];
export const textFont = (id) => TEXT_FONTS.find((f) => f.id === id) || TEXT_FONTS[0];

export function hexToRgb01(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0;
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}
