import type { Prisma } from '../../generated/prisma/client.js';

export interface CategoryView {
  id: string;
  name: string;
  type: string;
  icon: string | null;
  color: string | null;
  description: string | null;
  isDefault: boolean;
  isActive: boolean;
}

export function toCategoryView(
  c: Prisma.TransactionCategoryGetPayload<object>,
): CategoryView {
  return {
    id: c.id,
    name: c.name,
    type: c.type,
    icon: c.icon,
    color: c.color,
    description: c.description,
    isDefault: c.isDefault,
    isActive: c.isActive,
  };
}
