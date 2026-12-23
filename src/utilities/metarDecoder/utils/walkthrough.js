import { decodeMetar, decodeToken } from './metar';

export function metarSteps(input) {
  const d = decodeMetar(input);
  const text = input.trim().toUpperCase().replace(/=+$/, '').replace(/\s+/g, ' ');
  const main = text.split(' RMK ')[0].split(' ');
  const start = main.indexOf(d.station) + (d.time ? 2 : 1);
  const change = main.findIndex((t, i) => i >= start && /^(BECMG|TEMPO|PROB\d{2}|FM\d{6})$/.test(t));
  const tokens = main.slice(start, change < 0 ? undefined : change);
  const ctx = {};
  const rows = [];
  tokens.forEach((tok, i) => {
    // "1 1/2SM" is one value written as two words.
    if (/^\d$/.test(tok) && /SM$/.test(tokens[i + 1] || '')) {
      ctx.prevToken = tok;
      return;
    }
    const written = ctx.prevToken ? `${ctx.prevToken} ${tok}` : tok;
    const r = decodeToken(tok, ctx);
    ctx.prevToken = null;
    if (r) rows.push([written, r]);
  });
  return [
    { title: 'Who, where and when', text: 'Reports always start the same way: the type, the airport’s four-letter code, then the day and time in UTC.', rows: [['Type', d.type === 'TAF' ? 'TAF, a forecast' : `${d.type}, an observation`], ['Airport', d.station], ...(d.time ? [['Time', d.time]] : [])] },
    ...rows.map(([tok, [k, v]]) => ({ title: tok, text: `This group is recognised by its shape. It means ${k.toLowerCase()}:`, value: v })),
    ...d.groups.map((g) => ({ title: g.title, text: 'This part describes a change that is expected.', rows: g.rows })),
    ...(d.category ? [{ title: 'Sum it up', text: 'Pilots sort conditions by how far they can see and how low the cloud is.', value: d.category.text, tone: 'ok' }] : []),
  ];
}
