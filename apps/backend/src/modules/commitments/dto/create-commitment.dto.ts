import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { IsDateOnly } from '../../../common/validation/date-only.js';
import { CommitmentPriority } from '../../../generated/prisma/enums.js';

/**
 * Frequencies the scheduler supports. CUSTOM is refused: the schema has no
 * field to describe a custom rule, so its dates could not be calculated.
 */
export const SUPPORTED_FREQUENCIES = [
  'ONE_TIME',
  'DAILY',
  'WEEKLY',
  'BIWEEKLY',
  'MONTHLY',
  'QUARTERLY',
  'YEARLY',
] as const;
export type SupportedFrequency = (typeof SUPPORTED_FREQUENCIES)[number];

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** A bill or other obligation (api-specification.md §11.1). */
export class CreateCommitmentDto {
  @Transform(trim)
  @IsString()
  @Length(1, 100, { message: 'Enter a name of up to 100 characters.' })
  name!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  description?: string;

  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  amount!: string;

  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency!: string;

  @IsIn(SUPPORTED_FREQUENCIES, {
    message: `frequency must be one of ${SUPPORTED_FREQUENCIES.join(', ')}.`,
  })
  frequency!: SupportedFrequency;

  @IsOptional()
  @IsEnum(CommitmentPriority)
  priority?: CommitmentPriority;

  /** Must be paid (rent, school fees) vs. can be skipped. Default true. */
  @IsOptional()
  @IsBoolean()
  isMandatory?: boolean;

  /** When it is (first) due: the anchor of the schedule. */
  @IsDateOnly()
  nextDueDate!: string;
}
