import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { IsDateOnly } from '../../../common/validation/date-only.js';

/**
 * Editable goal fields (spec §13.4). Currency is fixed, and progress is not
 * editable: it is derived from contributions (3.4.5).
 */
export class UpdateSavingsGoalDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 100, { message: 'Enter a name of up to 100 characters.' })
  name?: string;

  @IsOptional()
  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter a target greater than zero, in whole minor units.',
  })
  targetAmount?: string;

  /** YYYY-MM-DD, or null to remove the deadline. */
  @IsOptional()
  @IsDateOnly()
  targetDate?: string | null;
}
