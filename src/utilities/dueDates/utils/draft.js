// A new-item form filled in from a draft sent by another tool (the Document Reader's bill or ID).
// Only fields the draft has are used; anything else keeps the kind's own default.
import { CURRENCIES } from '../../expenseManager/utils/money';
import { KINDS, blankForm } from './items';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function formFromDraft(draft, state) {
  const kind = KINDS[draft.kind] ? draft.kind : 'bill';
  const form = blankForm(kind, state);
  return {
    ...form,
    name: String(draft.name || '').slice(0, 100),
    amount: draft.amount || form.amount,
    currency: CURRENCIES.includes(draft.currency) ? draft.currency : form.currency,
    start: ISO.test(draft.date || '') ? draft.date : form.start,
    notes: String(draft.notes || '').slice(0, 500),
  };
}
