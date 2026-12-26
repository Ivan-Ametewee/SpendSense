/**
 * Categories every new user starts with (database-schema.md §6.3), chosen
 * for how people in Ghana earn and spend. Icons are Material Symbols names
 * the mobile app maps to glyphs. Users can rename or archive them; history
 * keeps pointing at the same category rows.
 */
export interface DefaultCategory {
  name: string;
  type: 'INCOME' | 'EXPENSE';
  icon: string;
  description?: string;
}

export const DEFAULT_INCOME_CATEGORIES: readonly DefaultCategory[] = [
  { name: 'Salary', type: 'INCOME', icon: 'payments' },
  { name: 'Business income', type: 'INCOME', icon: 'storefront' },
  {
    name: 'Side work',
    type: 'INCOME',
    icon: 'handyman',
    description: 'Freelance, gigs and part-time work',
  },
  {
    name: 'Remittances',
    type: 'INCOME',
    icon: 'family_restroom',
    description: 'Money from family or friends, at home or abroad',
  },
  { name: 'Gifts', type: 'INCOME', icon: 'redeem' },
  {
    name: 'Interest & returns',
    type: 'INCOME',
    icon: 'savings',
    description: 'Interest, dividends, investment returns',
  },
  { name: 'Other income', type: 'INCOME', icon: 'add_circle' },
];
