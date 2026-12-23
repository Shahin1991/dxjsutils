import { b64urlDecode } from './jwt';

const pretty = (o) => JSON.stringify(o, null, 2);
const when = (s) => new Date(s * 1000).toUTCString();

export function jwtSteps(raw, now = Date.now()) {
  const parts = raw.trim().replace(/^Bearer\s+/i, '').split('.');
  if (parts.length < 2) return null;
  const [h, p, sig = ''] = parts;
  const header = b64urlDecode(h);
  const payload = b64urlDecode(p);
  const times = [['iat', 'Issued'], ['nbf', 'Not valid before'], ['exp', 'Expires']].filter(([k]) => typeof payload?.[k] === 'number');
  const expired = typeof payload?.exp === 'number' && payload.exp * 1000 < now;
  return [
    { title: 'Split at the dots', text: 'A token is separate pieces joined with dots: a header, a payload and a signature.', rows: [['Header', h], ['Payload', p], ['Signature', sig || '(empty)']] },
    { title: 'Decode the header', text: `The header is Base64 text, so it can simply be turned back. It says how the token was signed${header?.alg ? `: ${header.alg}` : ''}.`, value: pretty(header) },
    { title: 'Decode the payload', text: 'The payload is decoded the same way. No password was needed, so anyone holding a token can read it. Never put secrets in one.', value: pretty(payload) },
    {
      title: 'Read the times',
      text: times.length ? `Times are written as seconds since 1 January 1970.${payload.exp === undefined ? ' There is no expiry time in this one.' : expired ? ' This token has expired.' : ' This token has not expired.'}` : 'This token has no times in it, so on its own it never expires.',
      rows: times.map(([k, label]) => [label, String(payload[k]), when(payload[k])]),
    },
    {
      title: 'The signature',
      text: String(header?.alg).toLowerCase() === 'none' || !sig
        ? 'This token is not signed, so anyone could have written it.'
        : 'The issuer mixed the first two pieces with a key to make this. Changing one letter of the payload would make it wrong. Checking it needs the key, so this tool does not say whether the token is genuine.',
      value: sig || '(empty)',
    },
  ];
}
