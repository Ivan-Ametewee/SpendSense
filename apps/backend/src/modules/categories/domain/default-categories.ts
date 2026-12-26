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

export const DEFAULT_EXPENSE_CATEGORIES: readonly DefaultCategory[] = [
  {
    name: 'Food & groceries',
    type: 'EXPENSE',
    icon: 'restaurant',
    description: 'Market, groceries, chop bar and eating out',
  },
  {
    name: 'Transport',
    type: 'EXPENSE',
    icon: 'directions_bus',
    description: 'Trotro, taxi, ride-hailing and fuel',
  },
  { name: 'Rent & housing', type: 'EXPENSE', icon: 'home' },
  {
    name: 'Utilities',
    type: 'EXPENSE',
    icon: 'bolt',
    description: 'Electricity (ECG prepaid), water, gas',
  },
  { name: 'Airtime & data', type: 'EXPENSE', icon: 'smartphone' },
  {
    name: 'Mobile Money fees',
    type: 'EXPENSE',
    icon: 'receipt_long',
    description: 'MoMo transfer, cash-out and e-levy charges',
  },
  {
    name: 'Education',
    type: 'EXPENSE',
    icon: 'school',
    description: 'School fees, books and courses',
  },
  {
    name: 'Health',
    type: 'EXPENSE',
    icon: 'medical_services',
    description: 'Hospital, pharmacy and insurance',
  },
  {
    name: 'Family support',
    type: 'EXPENSE',
    icon: 'diversity_3',
    description: 'Money sent to family and dependants',
  },
  {
    name: 'Church & giving',
    type: 'EXPENSE',
    icon: 'volunteer_activism',
    description: 'Tithes, offerings, donations and funeral contributions',
  },
  { name: 'Clothing & personal care', type: 'EXPENSE', icon: 'checkroom' },
  { name: 'Entertainment', type: 'EXPENSE', icon: 'celebration' },
  { name: 'Other expenses', type: 'EXPENSE', icon: 'more_horiz' },
];

/** Everything provisioned for a new user. */
export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  ...DEFAULT_INCOME_CATEGORIES,
  ...DEFAULT_EXPENSE_CATEGORIES,
];
