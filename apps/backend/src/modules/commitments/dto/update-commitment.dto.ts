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
import {
  SUPPORTED_FREQUENCIES,
  type SupportedFrequency,
} from './create-commitment.dto.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Editable commitment fields (spec §11.4). Currency is fixed; status changes
 * go through pause/resume/complete/cancel.
 */
export class UpdateCommitmentDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 100, { message: 'Enter a name of up to 100 characters.' })
  name?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  amount?: string;

  @IsOptional()
  @IsIn(SUPPORTED_FREQUENCIES, {
    message: `frequency must be one of ${SUPPORTED_FREQUENCIES.join(', ')}.`,
  })
  frequency?: SupportedFrequency;

  @IsOptional()
  @IsEnum(CommitmentPriority)
  priority?: CommitmentPriority;

  @IsOptional()
  @IsBoolean()
  isMandatory?: boolean;

  @IsOptional()
  @IsDateOnly()
  nextDueDate?: string;
}
