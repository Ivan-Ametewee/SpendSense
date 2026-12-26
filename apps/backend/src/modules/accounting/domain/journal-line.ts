import type { EntrySide } from './accounting.enums.js';
import type { Money } from './value-objects/money.vo.js';

/** A validated journal line: one side, a positive amount. */
export interface JournalLineSpec {
  ledgerAccountId: string;
  side: EntrySide;
  amount: Money;
}
