// Placement maths for page numbers and watermarks, in PDF points with the origin at the
// bottom left of the page. Kept free of pdf-lib so it can be tested directly.

export const NUMBER_FORMATS = {
  plain: (n) => `${n}`,
  pageOf: (n, total) => `Page ${n} of ${total}`,
  slash: (n, total) => `${n} / ${total}`,
  dashed: (n) => `- ${n} -`,
};

export const POSITIONS = ['bottom-center', 'bottom-right', 'bottom-left', 'top-center', 'top-right', 'top-left'];

export function pageLabel(format, n, total) {
  return (NUMBER_FORMATS[format] || NUMBER_FORMATS.plain)(n, total);
}

// Where to draw a label of the given width so it sits in the chosen corner or edge,
// `margin` points in from the page edges.
export function labelOrigin({ width, height }, textWidth, fontSize, position, margin) {
  const [v, h] = position.split('-');
  const x = h === 'left' ? margin : h === 'right' ? width - margin - textWidth : (width - textWidth) / 2;
  const y = v === 'top' ? height - margin - fontSize * 0.72 : margin;
  return { x, y };
}

// pdf-lib rotates text around its starting point, so to centre rotated text on the page the
// starting point has to move back along the text direction by half its width and down by half
// its cap height (about 0.7 of the font size for Helvetica).
export function centeredRotatedOrigin({ width, height }, textWidth, fontSize, angleDeg) {
  const t = (angleDeg * Math.PI) / 180;
  const capHalf = (fontSize * 0.7) / 2;
  return {
    x: width / 2 - (textWidth / 2) * Math.cos(t) + capHalf * Math.sin(t),
    y: height / 2 - (textWidth / 2) * Math.sin(t) - capHalf * Math.cos(t),
  };
}

// Largest font size, up to `wanted`, at which text of width `widthAt1` (at size 1) fits the
// page diagonal with some room to spare.
export function fitDiagonal({ width, height }, widthAt1, wanted) {
  const diagonal = Math.hypot(width, height) * 0.8;
  return Math.max(6, Math.min(wanted, diagonal / Math.max(widthAt1, 0.01)));
}
