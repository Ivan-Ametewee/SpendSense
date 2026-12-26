import { IsEnum, IsOptional } from 'class-validator';
import { DebtStatus, DebtType } from '../../../generated/prisma/enums.js';

/** Filters for GET /debts (api-specification.md §14.2). */
export class ListDebtsQuery {
  @IsOptional()
  @IsEnum(DebtType)
  type?: DebtType;

  @IsOptional()
  @IsEnum(DebtStatus)
  status?: DebtStatus;
}
