// Wording that turns up again and again in scam messages (English). Real messages can use it too.

const URGENCY = /\burgent(ly)?\b|\bimmediate(ly)?\b|\bact now\b|\bfinal (notice|warning|reminder)\b|\bwithin \d+ ?(hours?|hrs?|days?)\b|\b(by|before) (today|tonight|midnight)\b|\bexpires? (today|tonight|soon)\b|\bto avoid\b|\blast chance\b/i;
const MONEY = /\bpay(ment|ments)?\b|\bfees?\b|\bfines?\b|\binvoice\b|\boverdue\b|\bamount due\b|\bbalance\b|\bsettle\b|\btransfer\b/i;
// "Pay ... now" and "payment due today" are a demand and a hurry in one.
const PAY_NOW = /\bpay\b[^.!?\n]{0,40}?\b(now|today|tonight)\b|\b(payment|fee|fine) (is )?due (now|today|tonight)\b/i;
const NOT_URGENT = /\b(no|not)\s+(\w+\s+){0,3}?(urgent(ly)?|immediately)\b/gi;

// What can be "suspended" or "locked", and the words for it.
const HELD = String.raw`\b(account|apple id|card|membership|subscription)\b`;
const BLOCKED = String.raw`\b(suspend|lock|unlock|block|froz|freez|restrict|disabl|deactivat)\w*|\bon hold\b|\blimited\b`;
const ACCOUNT = new RegExp(`${HELD}[^.!?\\n]{0,40}?(${BLOCKED})|(${BLOCKED})[^.!?\\n]{0,30}?${HELD}`, 'i');

const first = (pattern) => (text) => text.match(pattern)?.[0];

// Each `find` returns the words that matched, if any.
const PHRASES = [
  {
    id: 'toll',
    label: 'An unpaid road toll',
    find: (text) => first(/\btolls?\b|\be-?z ?pass\b|\bsalik\b/i)(text.replace(/\bdeath tolls?\b/gi, '')),
    explain: 'Fake toll bills ask for a small amount so that you type in your card details. Check your balance in the toll operator’s own app or website.',
  },
  {
    id: 'parcel',
    label: 'A parcel or delivery problem',
    find: first(/\b(parcels?|packages?|shipments?|deliver(y|ies|ed)?|redelivery)\b/i),
    explain: '“Your parcel is held” messages are sent to everyone, hoping you are expecting one. Check the tracking number on the courier’s own website.',
  },
  {
    id: 'account',
    label: 'A suspended or locked account',
    find: first(ACCOUNT),
    explain: 'The aim is to make you worry and sign in on a copy of the real page. Open the official app yourself and see whether anything is wrong.',
  },
  {
    id: 'gift-card',
    label: 'Payment by gift card',
    find: first(/\bgift ?-?cards?\b|\b(itunes|google play|steam) cards?\b/i),
    explain: 'No company, bank or government office asks to be paid in gift cards. Anyone who asks for the card numbers is taking the money.',
  },
  {
    id: 'payment',
    label: 'Pressure to pay quickly',
    // A demand for money together with a hurry.
    find: (text) => {
      const calm = text.replace(NOT_URGENT, '');
      const hurry = first(URGENCY)(calm);
      const money = first(MONEY)(calm);
      return hurry && money ? `${money} … ${hurry}` : first(PAY_NOW)(calm);
    },
    explain: 'Scammers rush you so that you act before you check. A real bill can wait while you confirm it with the sender.',
  },
];

export function findPhrases(text) {
  return PHRASES.flatMap(({ id, label, find, explain }) => {
    const found = find(text);
    return found ? [{ id, label, found, explain }] : [];
  });
}
