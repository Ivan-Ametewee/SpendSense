import { DEFAULT_INCOME_CATEGORIES } from './default-categories.js';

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
