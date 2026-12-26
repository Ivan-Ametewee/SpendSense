import {
  DEFAULT_CATEGORIES,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from './default-categories.js';

describe('default income categories (Task 3.1.1)', () => {
  it('are all income categories with unique names and an icon', () => {
    const names = DEFAULT_INCOME_CATEGORIES.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    for (const c of DEFAULT_INCOME_CATEGORIES) {
      expect(c.type).toBe('INCOME');
      expect(c.icon).toMatch(/^[a-z_]+$/);
      expect(c.name.length).toBeLessThanOrEqual(50);
    }
  });

  it('cover common sources, with a catch-all', () => {
    const names = DEFAULT_INCOME_CATEGORIES.map((c) => c.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'Salary',
        'Business income',
        'Remittances',
        'Other income',
      ]),
    );
  });
});

describe('default expense categories (Task 3.1.2)', () => {
  it('are all expense categories with unique names and an icon', () => {
    const names = DEFAULT_EXPENSE_CATEGORIES.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    for (const c of DEFAULT_EXPENSE_CATEGORIES) {
      expect(c.type).toBe('EXPENSE');
      expect(c.icon).toMatch(/^[a-z_0-9]+$/);
      expect(c.name.length).toBeLessThanOrEqual(50);
    }
  });

  it('cover everyday Ghanaian spending, with a catch-all', () => {
    const names = DEFAULT_EXPENSE_CATEGORIES.map((c) => c.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'Food & groceries',
        'Transport',
        'Airtime & data',
        'Mobile Money fees',
        'Other expenses',
      ]),
    );
  });

  it('do not include transfers, savings or debt repayment (not expenses)', () => {
    const names = DEFAULT_EXPENSE_CATEGORIES.map((c) => c.name.toLowerCase());
    for (const word of ['saving', 'transfer', 'loan', 'debt']) {
      expect(names.some((n) => n.includes(word))).toBe(false);
    }
  });

  it('are all provisioned together with the income categories', () => {
    expect(DEFAULT_CATEGORIES).toHaveLength(
      DEFAULT_INCOME_CATEGORIES.length + DEFAULT_EXPENSE_CATEGORIES.length,
    );
  });
});
