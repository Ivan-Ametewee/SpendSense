import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const MINOR_UNITS = /^\d{1,18}$/;

/**
 * One journal line: exactly one of debitAmount / creditAmount, as a string
 * of positive integer minor units (checked by the journal validator).
 */
export class JournalLineDto {
  @IsUUID()
  ledgerAccountId!: string;

  @IsOptional()
  @Matches(MINOR_UNITS, { message: 'Debit must be whole minor units.' })
  debitAmount?: string;

  @IsOptional()
  @Matches(MINOR_UNITS, { message: 'Credit must be whole minor units.' })
  creditAmount?: string;

  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency!: string;
}

/** Input for creating a journal entry through the accounting service. */
export class CreateJournalEntryDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  /** ISO 8601 timestamp of the underlying financial event. */
  @IsDateString({ strict: true })
  entryDate!: string;

  @Length(3, 3)
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @ValidateNested({ each: true })
  @Type(() => JournalLineDto)
  @ArrayMinSize(2, { message: 'A journal entry needs at least two lines.' })
  lines!: JournalLineDto[];
}
