// A new-expense form filled in from a draft sent by another tool (the Document Reader's receipt).
// Only fields the draft has are used; anything else keeps the form's own default.
import { guessCategory } from './bankImport';
import { blankForm } from './ledger';
import { CURRENCIES } from './money';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function formFromDraft(draft, state) {
  const form = blankForm('expense', state);
  const description = String(draft.description || '').slice(0, 200);
  return {
    ...form,
    description,
    amount: draft.amount || form.amount,
    currency: CURRENCIES.includes(draft.currency) ? draft.currency : form.currency,
    date: ISO.test(draft.date || '') ? draft.date : form.date,
    category: description ? guessCategory(description) : form.category,
    notes: String(draft.notes || '').slice(0, 500),
  };
}
