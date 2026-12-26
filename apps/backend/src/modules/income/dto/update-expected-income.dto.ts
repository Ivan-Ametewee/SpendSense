import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { IsDateOnly } from '../../../common/validation/date-only.js';
import { ConfidenceLevel } from '../../../generated/prisma/enums.js';

/** Statuses a user may set directly; RECEIVED and CANCELLED have workflows. */
export const USER_SETTABLE_STATUSES = [
  'EXPECTED',
  'CONFIRMED',
  'DELAYED',
] as const;

/** Currency is fixed: it must match the source and future receipt. */
export class UpdateExpectedIncomeDto {
  @IsOptional()
  @IsUUID()
  incomeSourceId?: string;

  @IsOptional()
  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  amount?: string;

  @IsOptional()
  @IsDateOnly()
  expectedDate?: string;

  @IsOptional()
  @IsEnum(ConfidenceLevel)
  confidence?: ConfidenceLevel;

  @IsOptional()
  @IsIn(USER_SETTABLE_STATUSES, {
    message: 'status must be EXPECTED, CONFIRMED or DELAYED.',
  })
  status?: (typeof USER_SETTABLE_STATUSES)[number];

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(500)
  notes?: string;
}
