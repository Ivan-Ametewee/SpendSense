import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

/** Confirms expected income arrived (api-specification.md §10.4). */
export class ReceiveExpectedIncomeDto {
  /** The account the money was paid into. */
  @IsUUID()
  accountId!: string;

  /** What actually arrived; defaults to the expected amount. */
  @IsOptional()
  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  receivedAmount?: string;

  /** When it arrived (ISO 8601); defaults to now. */
  @IsOptional()
  @IsDateString({ strict: true })
  receivedDate?: string;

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
