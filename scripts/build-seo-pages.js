// Runs after `npm run build`. Search engines ignore "#/..." fragments, so this writes one HTML page per
// web tool (build/<id>.html, served as /<id>) with its own title, description, canonical URL,
// structured data and help text, plus sitemap.xml and robots.txt. React replaces the text on load.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const SITE = (process.env.SITE_URL || 'https://tools.shahinnazer.com').replace(/\/+$/, '');
const ROOT = path.join(__dirname, '..');
const BUILD = path.join(ROOT, 'build');
const HOME_TITLE = 'Tool Hangar - Free online tools that run in your browser';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

async function loadConfig(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dx-seo-'));
  const file = path.join(dir, `${name}.mjs`);
  fs.copyFileSync(path.join(ROOT, 'src/config', `${name}.js`), file);
  try {
    return await import(pathToFileURL(file).href);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function page(template, { url, title, description, data, body }) {
  const head = [
    '<meta name="dx-path-routing" content=""/>',
    '<link rel="manifest" href="/manifest.webmanifest"/>',
    '<meta name="theme-color" content="#000000"/>',
    `<meta name="description" content="${esc(description)}"/>`,
    `<link rel="canonical" href="${url}"/>`,
    '<meta property="og:type" content="website"/>',
    '<meta property="og:site_name" content="Tool Hangar"/>',
    `<meta property="og:title" content="${esc(title)}"/>`,
    `<meta property="og:description" content="${esc(description)}"/>`,
    `<meta property="og:url" content="${url}"/>`,
    `<meta property="og:image" content="${SITE}/logo512.png"/>`,
    '<meta name="twitter:card" content="summary"/>',
    jsonLd(data),
    `<title>${esc(title)}</title>`,
  ].join('');
  return template
    .replace(/<meta name="description"[^>]*>/, '')
    .replace(/<title>[^<]*<\/title>/, () => head)
    .replace('<div id="root"></div>', () => `<div id="root"><main style="max-width:48rem;margin:0 auto;padding:2rem 1rem;font-family:system-ui,sans-serif">${body}</main></div>`);
}

const list = (tag, items) => `<${tag}>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</${tag}>`;
const links = (tools) => `<ul>${tools.map((u) => `<li><a href="/${u.id}">${esc(u.name)}</a>: ${esc(u.description)}</li>`).join('')}</ul>`;

async function main() {
  const { UTILITIES, CATEGORIES } = await loadConfig('utilities');
  const { HELP } = await loadConfig('help');
  const { HOW, HOW_GENERAL: G } = await loadConfig('howItWorks');
  const { WHY } = await loadConfig('why');
  const points = (items) => items.map((p) => `<h3>${esc(p.title)}</h3><p>${esc(p.text)}</p>`).join('');
  const tools = UTILITIES.filter((u) => !u.electronOnly);
  const indexFile = path.join(BUILD, 'index.html');
  const template = fs.readFileSync(indexFile, 'utf8');
  if (!template.includes('<div id="root"></div>')) throw new Error('build/index.html has already been processed; run "npm run build"');

  for (const u of tools) {
    const help = HELP[u.id] || {};
    const url = `${SITE}/${u.id}`;
    const body = [
      `<nav><a href="/">All tools</a></nav><h1>${esc(u.name)}</h1><p>${esc(u.description)}</p>`,
      help.summary && help.summary !== u.description ? `<p>${esc(help.summary)}</p>` : '',
      help.howTo ? `<h2>How to use ${esc(u.name)}</h2>${list('ol', help.howTo)}` : '',
      help.inputs ? `<h2>Input</h2><p>${esc(help.inputs)}</p>` : '',
      help.outputs ? `<h2>Output</h2><p>${esc(help.outputs)}</p>` : '',
      help.example ? `<h2>Example</h2><pre style="white-space:pre-wrap">${esc(help.example)}</pre>` : '',
      help.tips ? `<h2>Tips</h2>${list('ul', help.tips)}` : '',
      HOW[u.id] ? `<h2>How ${esc(u.name)} works</h2>${list('ol', HOW[u.id].steps)}<p><strong>Where your data goes:</strong> ${esc(HOW[u.id].data)}</p><p><a href="/how-it-works">How can it work without a server?</a></p>` : '',
      `<h2>More ${esc(u.category)} tools</h2>${links(tools.filter((t) => t.category === u.category && t.id !== u.id))}`,
    ].join('');
    fs.writeFileSync(path.join(BUILD, `${u.id}.html`), page(template, {
      url,
      title: `${u.name} - Free online tool | Tool Hangar`,
      description: u.description,
      body,
      data: {
        '@context': 'https://schema.org', '@type': 'WebApplication', name: u.name, url, description: u.description,
        applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        ...(u.keywords ? { keywords: u.keywords.join(', ') } : {}),
      },
    }));
  }

  const description = `${tools.length} free online tools for everyday work and development: PDF, images, JSON, converters, calculators, encoders and more. No sign-up, no ads.`;
  fs.writeFileSync(indexFile, page(template, {
    url: `${SITE}/`,
    title: HOME_TITLE,
    description,
    body: `<h1>Free online tools that run in your browser</h1><p>${esc(description)}</p><h2>${esc(WHY.title)}</h2><p>${esc(WHY.lead)}</p><p>${esc(WHY.body)}</p>${points(WHY.points)}<p><a href="/how-it-works">How it works without a server</a></p>${CATEGORIES.map((c) => {
      const group = tools.filter((u) => u.category === c);
      return group.length ? `<h2>${esc(c)}</h2>${links(group)}` : '';
    }).join('')}`,
    data: { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Tool Hangar', url: `${SITE}/`, description },
  }));

  const howDescription = 'A plain-language explanation of how each tool works in your browser, why your files and text are not uploaded, and how to check that yourself.';
  fs.writeFileSync(path.join(BUILD, 'how-it-works.html'), page(template, {
    url: `${SITE}/how-it-works`,
    title: 'How it works without uploading your data | Tool Hangar',
    description: howDescription,
    body: [
      `<nav><a href="/">All tools</a></nav><h1>How it works</h1><h2>${esc(G.title)}</h2><p>${esc(G.intro)}</p>`,
      G.compare.map((c) => `<h3>${esc(c.title)}</h3>${list('ol', c.steps)}`).join(''),
      points(G.points),
      `<h2>${esc(G.exceptionsTitle)}</h2>${list('ul', G.exceptions)}<h2>${esc(G.verifyTitle)}</h2>${list('ul', G.verify)}<h2>Every tool, explained</h2>`,
      tools.map((u) => `<h3><a href="/${u.id}">${esc(u.name)}</a></h3>${list('ol', HOW[u.id].steps)}<p><strong>Where your data goes:</strong> ${esc(HOW[u.id].data)}</p>`).join(''),
    ].join(''),
    data: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'How it works', url: `${SITE}/how-it-works`, description: howDescription },
  }));

  const urls = [`${SITE}/`, `${SITE}/how-it-works`, ...tools.map((u) => `${SITE}/${u.id}`)];
  fs.writeFileSync(path.join(BUILD, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
  fs.writeFileSync(path.join(BUILD, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  console.log(`Wrote ${tools.length} tool pages, sitemap.xml and robots.txt for ${SITE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
