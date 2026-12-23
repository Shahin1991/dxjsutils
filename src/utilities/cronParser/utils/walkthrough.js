import { FIELDS, nextRuns, parseCron } from './cron';

const LABEL = { second: 'Second', minute: 'Minute', hour: 'Hour', dom: 'Day of the month', month: 'Month', dow: 'Day of the week' };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function meaning(raw) {
  if (raw === '*' || raw === '?') return 'A star means any value.';
  const parts = [];
  if (raw.includes(',')) parts.push('Commas list separate choices.');
  if (raw.includes('-')) parts.push('A dash means from one value to another.');
  if (raw.includes('/')) parts.push('A slash means take steps of that size.');
  return parts.join(' ') || 'A single value.';
}

export function cronSteps(expr, from = new Date()) {
  const p = parseCron(expr);
  const defs = p.hasSeconds ? FIELDS : FIELDS.slice(1);
  const show = (key) => [...p.fields[key]].sort((a, b) => a - b).map((v) => (key === 'dow' ? DAYS[v] : v)).join(', ');
  const [run] = nextRuns(p, 1, from);
  const bothDays = !p.domStar && !p.dowStar;
  return [
    { title: 'Split at the spaces', text: `There are ${p.raw.length} parts, and each one's place says what it controls.`, rows: defs.map((d, i) => [LABEL[d.key], p.raw[i]]) },
    ...defs.map((d, i) => ({ title: `${LABEL[d.key]}: ${p.raw[i]}`, text: `${meaning(p.raw[i])} The allowed values are:`, value: show(d.key) })),
    { title: 'When does a day count?', text: bothDays ? 'Both day parts are set. Cron then runs when either one matches, not only when both do. This surprises many people.' : 'At most one of the two day parts is set, so a day counts when it fits both.', value: `Day of the month: ${show('dom')}\nDay of the week: ${show('dow')}` },
    { title: 'Find the next time', text: 'Starting from now, move forward until the month, day, hour and minute all fit.', value: run ? run.toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'medium' }) : 'Nothing fits in the next four years.', tone: run ? 'ok' : 'err' },
  ];
}
