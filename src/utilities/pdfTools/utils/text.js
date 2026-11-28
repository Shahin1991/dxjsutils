// Rebuild readable text from pdf.js text content items ({ str, hasEOL, transform }).
// pdf.js turns all whitespace into spaces and marks line ends with hasEOL, but some PDFs place
// each line as separate items without hasEOL, so a change in baseline (transform[5]) also starts
// a new line.
export function itemsToText(items) {
  let out = '';
  let lastY = null;
  items.forEach((it) => {
    const y = it.transform ? it.transform[5] : null;
    const height = it.transform ? Math.abs(it.transform[3]) || 10 : 10;
    if (lastY !== null && y !== null && Math.abs(y - lastY) > height * 0.5 && out && !out.endsWith('\n')) out += '\n';
    out += it.str;
    // pdf.js may follow a line with an empty end-of-line item; one line break is enough.
    if (it.hasEOL && !out.endsWith('\n')) out += '\n';
    if (y !== null) lastY = y;
  });
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function pagesToText(pages) {
  return pages.map((text, i) => `--- Page ${i + 1} ---\n${text}`).join('\n\n');
}
