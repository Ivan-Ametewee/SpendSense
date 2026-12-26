import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

/** Positive whole minor units as a string ("15000" = GH₵150.00). */
export const POSITIVE_MINOR_UNITS = /^[1-9]\d{0,17}$/;
const AMOUNT_MESSAGE =
  'Enter an amount greater than zero, in whole minor units.';

/** Income or expense recorded by the user (POST /transactions). */
export class CreateTransactionDto {
  @IsUUID()
  accountId!: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  /** Transfers use POST /transactions/transfers; adjustments are system-only. */
  @IsIn(['INCOME', 'EXPENSE'], { message: 'type must be INCOME or EXPENSE.' })
  type!: 'INCOME' | 'EXPENSE';

  @Matches(POSITIVE_MINOR_UNITS, { message: AMOUNT_MESSAGE })
  amount!: string;

  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  /** When the money actually moved (ISO 8601). */
  @IsDateString({ strict: true })
  transactionDate!: string;

  /** SYSTEM and RECURRING are assigned by the server, never by clients. */
  @IsOptional()
  @IsIn(['MANUAL', 'AI_ASSISTED', 'IMPORTED'])
  source?: 'MANUAL' | 'AI_ASSISTED' | 'IMPORTED';
}

/** Money moved between two of the user's accounts (POST /transactions/transfers). */
export class CreateTransferDto {
  @IsUUID()
  sourceAccountId!: string;

  @IsUUID()
  destinationAccountId!: string;

  @Matches(POSITIVE_MINOR_UNITS, { message: AMOUNT_MESSAGE })
  amount!: string;

  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsDateString({ strict: true })
  transactionDate!: string;
}
