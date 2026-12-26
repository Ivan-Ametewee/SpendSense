import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { IsDateOnly } from '../../../common/validation/date-only.js';

/**
 * Editable debt details (spec §14.4). Principal, type and currency are
 * fixed, and the outstanding amount is derived from recorded payments.
 */
export class UpdateDebtDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 100, { message: 'Enter a name of up to 100 characters.' })
  name?: string;

  /** YYYY-MM-DD, or null to remove it. */
  @IsOptional()
  @IsDateOnly()
  dueDate?: string | null;

  /** Annual percent, or null to remove it. */
  @IsOptional()
  @Matches(/^(100(\.0{1,4})?|\d{1,2}(\.\d{1,4})?)$/, {
    message: 'Enter an annual interest rate between 0 and 100.',
  })
  interestRate?: string | null;
}
