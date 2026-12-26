import {
  EntrySide,
  LedgerAccountType,
  NORMAL_BALANCE,
} from './accounting.enums.js';

/**
 * Default chart of accounts provisioned for every user.
 * Documented in docs/accounting/chart-of-accounts.md.
 */
export interface SystemAccountDefinition {
  code: string;
  name: string;
  accountType: LedgerAccountType;
  normalBalance: EntrySide;
}

const def = (
  code: string,
  name: string,
  accountType: LedgerAccountType,
): SystemAccountDefinition => ({
  code,
  name,
  accountType,
  normalBalance: NORMAL_BALANCE[accountType],
});

/** Well-known system account codes used by posting rules. */
export const SystemAccountCode = {
  CASH: '1000',
  BANK: '1010',
  MOBILE_MONEY: '1020',
  SAVINGS: '1030',
  OTHER_ASSETS: '1090',
  RECEIVABLES: '1100',
  PAYABLES: '2000',
  OPENING_BALANCE_EQUITY: '3000',
  INCOME: '4000',
  EXPENSES: '5000',
} as const;

export const DEFAULT_CHART_OF_ACCOUNTS: readonly SystemAccountDefinition[] = [
  def(SystemAccountCode.CASH, 'Cash', 'ASSET'),
  def(SystemAccountCode.BANK, 'Bank', 'ASSET'),
  def(SystemAccountCode.MOBILE_MONEY, 'Mobile Money', 'ASSET'),
  def(SystemAccountCode.SAVINGS, 'Savings', 'ASSET'),
  def(SystemAccountCode.OTHER_ASSETS, 'Other assets', 'ASSET'),
  def(SystemAccountCode.RECEIVABLES, 'Money lent (receivables)', 'ASSET'),
  def(SystemAccountCode.PAYABLES, 'Money owed (payables)', 'LIABILITY'),
  def(
    SystemAccountCode.OPENING_BALANCE_EQUITY,
    'Opening balance equity',
    'EQUITY',
  ),
  def(SystemAccountCode.INCOME, 'Income', 'INCOME'),
  def(SystemAccountCode.EXPENSES, 'Expenses', 'EXPENSE'),
];

/** Asset group whose code prefixes each financial account's ledger account. */
export const ASSET_GROUP_BY_ACCOUNT_TYPE = {
  CASH: SystemAccountCode.CASH,
  BANK: SystemAccountCode.BANK,
  MOBILE_MONEY: SystemAccountCode.MOBILE_MONEY,
  SAVINGS: SystemAccountCode.SAVINGS,
  OTHER: SystemAccountCode.OTHER_ASSETS,
} as const;

/** Code for the n-th (1-based) financial account in a group: "1020-001". */
export function financialAccountLedgerCode(
  groupCode: string,
  n: number,
): string {
  return `${groupCode}-${String(n).padStart(3, '0')}`;
}
