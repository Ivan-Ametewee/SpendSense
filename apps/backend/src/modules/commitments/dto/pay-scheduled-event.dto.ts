import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

/** Marks an occurrence as paid (api-specification.md §12.3). */
export class PayScheduledEventDto {
  /** The account the money was paid from. */
  @IsUUID()
  accountId!: string;

  /** What was actually paid; defaults to the occurrence's amount. */
  @IsOptional()
  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  amount?: string;

  /** When it was paid (ISO 8601); defaults to now. */
  @IsOptional()
  @IsDateString({ strict: true })
  paidAt?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(500)
  description?: string;
}
