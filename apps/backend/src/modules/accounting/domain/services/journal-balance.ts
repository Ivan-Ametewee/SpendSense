import { AccountingValidationError } from '../accounting.errors.js';
import type { JournalLineSpec } from '../journal-line.js';

export interface CurrencyTotals {
  debits: bigint;
  credits: bigint;
}

/** Total debits and credits per currency. */
export function totalsByCurrency(
  lines: readonly JournalLineSpec[],
): Map<string, CurrencyTotals> {
  const totals = new Map<string, CurrencyTotals>();
  for (const line of lines) {
    const code = line.amount.currency.code;
    const t = totals.get(code) ?? { debits: 0n, credits: 0n };
    if (line.side === 'DEBIT') t.debits += line.amount.amount;
    else t.credits += line.amount.amount;
    totals.set(code, t);
  }
  return totals;
}

/** Throws unless debits equal credits in every currency. */
export function assertBalanced(lines: readonly JournalLineSpec[]): void {
  if (lines.length < 2) {
    throw new AccountingValidationError(
      'A journal entry needs at least two lines.',
    );
  }
  const unbalanced = [...totalsByCurrency(lines)].filter(
    ([, t]) => t.debits !== t.credits,
  );
  if (unbalanced.length > 0) {
    throw new AccountingValidationError(
      'Debits and credits do not balance.',
      unbalanced.map(([currency, t]) => ({
        field: 'lines',
        message: `${currency}: debits ${t.debits} ≠ credits ${t.credits}`,
      })),
    );
  }
}
