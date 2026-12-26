import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { IsDateOnly } from '../../../common/validation/date-only.js';

/** A savings target (api-specification.md §13.1). */
export class CreateSavingsGoalDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 100, { message: 'Enter a name of up to 100 characters.' })
  name!: string;

  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter a target greater than zero, in whole minor units.',
  })
  targetAmount!: string;

  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency!: string;

  /** Optional deadline (YYYY-MM-DD). */
  @IsOptional()
  @IsDateOnly()
  targetDate?: string;
}
