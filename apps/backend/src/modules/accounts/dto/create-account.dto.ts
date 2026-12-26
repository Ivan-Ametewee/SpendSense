import { IsEnum, IsString, Length, Matches } from 'class-validator';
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
}
