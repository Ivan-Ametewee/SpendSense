import { IsEnum, IsOptional, IsString, Length, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import { AccountType } from '../../../generated/prisma/enums.js';

export class CreateAccountDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 100, { message: 'Enter an account name of up to 100 characters.' })
  name!: string;

  @IsEnum(AccountType, {
    message: 'Choose cash, bank, Mobile Money, savings or other.',
  })
  accountType!: AccountType;

  /** ISO 4217 code; support is checked by the service (INVALID_CURRENCY). */
  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency!: string;

  /**
   * Money already in the account, in minor units as a string of digits.
   * Posted to the ledger against opening balance equity.
   */
  @IsOptional()
  @Matches(/^\d{1,18}$/, {
    message: 'Opening balance must be a non-negative whole amount.',
  })
  openingBalance?: string;
}
