import { decodeBcbp } from './bcbp';

const rows = (fields) => fields.map((f) => [f.label, f.raw.replace(/ /g, '·'), f.text]);

export function boardingPassSteps(input, ref) {
  const d = decodeBcbp(input, ref);
  return [
    { title: 'One long line, no labels', text: 'The barcode holds plain text. There are no labels in it: every item has a fixed place and a fixed length, so the reader counts characters. Dots below stand for spaces.', value: input.trimEnd().replace(/ /g, '·') },
    { title: 'The first 23 characters', text: 'They hold the format, the number of flights, a name that always takes 20 characters, and whether it is an e-ticket.', rows: rows(d.header) },
    ...d.legs.flatMap((leg, i) => {
      const which = d.legs.length > 1 ? `Flight ${i + 1}: ` : '';
      return [
        { title: `${which}the journey`, text: 'Seven characters for the booking, three for each airport, then the airline, the flight number and the date. The date is only the day of the year, so the year is a guess.', rows: rows(leg.slice(0, 6)) },
        { title: `${which}your place on board`, text: 'One letter for the cabin, four characters for the seat, then your check-in number and status.', rows: rows(leg.slice(6, 10)) },
        ...(leg.length > 10 ? [{ title: `${which}extras from the airline`, text: 'This part can be any length, so it starts by saying how long it is.', rows: rows(leg.slice(10)) }] : []),
      ];
    }),
    ...(d.unique?.length ? [{ title: 'How it was issued', text: 'Once per pass, whatever the number of flights.', rows: rows(d.unique) }] : []),
    { title: 'What this means for you', text: `Nothing here is locked: anyone who can photograph the barcode can read it, including your booking reference. ${d.security ? 'It ends with a digital signature, which shows if it was altered but does not hide anything. ' : ''}Do not post pictures of your boarding pass.` },
  ];
}
