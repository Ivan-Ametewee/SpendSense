import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { IsDateOnly } from '../../../common/validation/date-only.js';
import { ConfidenceLevel } from '../../../generated/prisma/enums.js';

/** Income the user expects to receive (api-specification.md §10.1). */
export class CreateExpectedIncomeDto {
  @IsOptional()
  @IsUUID()
  incomeSourceId?: string;

  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  amount!: string;

  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency!: string;

  @IsDateOnly()
  expectedDate!: string;

  /** How sure the user is (default MEDIUM). */
  @IsOptional()
  @IsEnum(ConfidenceLevel)
  confidence?: ConfidenceLevel;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(500)
  notes?: string;
}
