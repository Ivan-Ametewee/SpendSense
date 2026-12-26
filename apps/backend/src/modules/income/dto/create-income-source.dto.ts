import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, Length, Matches } from 'class-validator';
import { IncomeFrequency } from '../../../generated/prisma/enums.js';

/** A regular or irregular source of income (api-specification.md §9.1). */
export class CreateIncomeSourceDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 100, { message: 'Enter a name of up to 100 characters.' })
  name!: string;

  @IsEnum(IncomeFrequency, {
    message: `frequency must be one of ${Object.values(IncomeFrequency).join(', ')}.`,
  })
  frequency!: IncomeFrequency;

  /** Typical amount per payment, in positive minor units (omit if unknown). */
  @IsOptional()
  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  expectedAmount?: string;

  /** ISO 4217 code; support is checked by the service (INVALID_CURRENCY). */
  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency!: string;
}
