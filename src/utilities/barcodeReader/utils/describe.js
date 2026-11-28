// Work out what a decoded barcode holds, so the reader can show it plainly and offer the right
// next step. Pure functions, tested in Jest.
import { decodeBcbp } from '../../boardingPass/utils/bcbp';

// Wi-Fi QR codes: WIFI:T:WPA;S:Home Network;P:secret;H:false;;  Backslash escapes \; \, \: \\ and \".
export function parseWifi(text) {
  if (!/^WIFI:/i.test(text)) return null;
  const fields = {};
  const body = text.slice(5);
  let key = '';
  let value = '';
  let inKey = true;
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i];
    if (c === '\\' && i + 1 < body.length) {
      if (inKey) key += body[i + 1];
      else value += body[i + 1];
      i += 1;
    } else if (inKey && c === ':') {
      inKey = false;
    } else if (!inKey && c === ';') {
      fields[key.toUpperCase()] = value;
      key = '';
      value = '';
      inKey = true;
    } else if (inKey) {
      key += c;
    } else {
      value += c;
    }
  }
  if (!inKey && key) fields[key.toUpperCase()] = value;
  if (!('S' in fields)) return null;
  const type = (fields.T || '').toUpperCase();
  return {
    network: fields.S,
    password: fields.P || '',
    security: type === 'NOPASS' || !type ? 'None' : type === 'WEP' ? 'WEP' : type.startsWith('SAE') ? 'WPA3' : 'WPA/WPA2',
    hidden: /^true$/i.test(fields.H || ''),
  };
}

function parseUrl(text) {
  const t = text.trim();
  if (!/^https?:\/\/\S+$/i.test(t)) return null;
  try {
    const u = new URL(t);
    return { href: u.href, host: u.hostname };
  } catch (e) {
    return null;
  }
}

// { kind: 'boarding-pass' | 'wifi' | 'url' | 'email' | 'phone' | 'contact' | 'text', ...details }
export function describeCode(text) {
  const url = parseUrl(text);
  if (url) return { kind: 'url', ...url };
  const wifi = parseWifi(text);
  if (wifi) return { kind: 'wifi', ...wifi };
  if (/^M[1-4]/.test(text) && text.length >= 58) {
    try {
      const d = decodeBcbp(text);
      const name = d.header?.find((f) => f.label === 'Passenger name')?.text || '';
      return { kind: 'boarding-pass', name, legs: d.legs.length };
    } catch (e) {
      // not a boarding pass after all
    }
  }
  const mail = /^mailto:([^?]+)/i.exec(text.trim());
  if (mail) return { kind: 'email', address: decodeURIComponent(mail[1]) };
  const tel = /^tel:([+\d\s()-]+)$/i.exec(text.trim());
  if (tel) return { kind: 'phone', number: tel[1].trim() };
  if (/^BEGIN:VCARD/i.test(text) || /^MECARD:/i.test(text)) return { kind: 'contact' };
  return { kind: 'text' };
}

// Readable names for zxing's format identifiers (its own labels, from barcodeFormat.d.ts).
const FORMAT_NAMES = {
  Codabar: 'Codabar', Code39: 'Code 39', Code39Std: 'Code 39 Standard', Code39Ext: 'Code 39 Extended',
  Code32: 'Code 32', PZN: 'Pharmazentralnummer', Code93: 'Code 93', Code128: 'Code 128', ITF: 'ITF',
  ITF14: 'ITF-14', DataBar: 'DataBar', DataBarOmni: 'DataBar Omni', DataBarStk: 'DataBar Stacked',
  DataBarStkOmni: 'DataBar Stacked Omni', DataBarLtd: 'DataBar Limited', DataBarExp: 'DataBar Expanded',
  DataBarExpStk: 'DataBar Expanded Stacked', EANUPC: 'EAN/UPC', EAN13: 'EAN-13', EAN8: 'EAN-8', ISBN: 'ISBN',
  UPCA: 'UPC-A', UPCE: 'UPC-E', Telepen: 'Telepen', TelepenAlpha: 'Telepen Alpha',
  TelepenNumeric: 'Telepen Numeric', OtherBarcode: 'Other barcode', DXFilmEdge: 'DX Film Edge',
  PDF417: 'PDF417', CompactPDF417: 'Compact PDF417', MicroPDF417: 'MicroPDF417', Aztec: 'Aztec',
  AztecCode: 'Aztec', AztecRune: 'Aztec Rune', QRCode: 'QR code', QRCodeModel1: 'QR code (model 1)',
  QRCodeModel2: 'QR code', MicroQRCode: 'Micro QR code', RMQRCode: 'rMQR code', DataMatrix: 'Data Matrix',
  MaxiCode: 'MaxiCode',
};

export function formatName(format) {
  return FORMAT_NAMES[format] || format.replace(/([a-z])([A-Z0-9])/g, '$1 $2');
}
