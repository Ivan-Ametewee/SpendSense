import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { IsDateOnly } from '../../../common/validation/date-only.js';
import { DebtType } from '../../../generated/prisma/enums.js';

/** Money the user owes or is owed (api-specification.md §14.1). */
export class CreateDebtDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 100, { message: 'Enter a name of up to 100 characters.' })
  name!: string;

  @IsEnum(DebtType, { message: 'type must be MONEY_OWED or MONEY_LENT.' })
  type!: DebtType;

  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  principalAmount!: string;

  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency!: string;

  @IsOptional()
  @IsDateOnly()
  dueDate?: string;

  /** Annual rate in percent, e.g. "12.5" (up to 4 decimals, at most 100). */
  @IsOptional()
  @Matches(/^(100(\.0{1,4})?|\d{1,2}(\.\d{1,4})?)$/, {
    message: 'Enter an annual interest rate between 0 and 100.',
  })
  interestRate?: string;

  /**
   * The account the money moved through now: where a loan was paid into, or
   * where lent money came from. Omit for a debt that already existed.
   */
  @IsOptional()
  @IsUUID()
  accountId?: string;
}
