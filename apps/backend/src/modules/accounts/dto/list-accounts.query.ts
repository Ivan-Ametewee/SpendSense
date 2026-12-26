import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, Matches } from 'class-validator';
import { AccountType } from '../../../generated/prisma/enums.js';

export class ListAccountsQuery {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'active must be true or false.' })
  active?: boolean;

  @IsOptional()
  @IsEnum(AccountType)
  accountType?: AccountType;

  @IsOptional()
  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency?: string;
}
