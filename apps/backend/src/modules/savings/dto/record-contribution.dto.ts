import { IsDateString, IsOptional, IsUUID, Matches } from 'class-validator';

/**
 * Money moved towards a goal (api-specification.md §13.5). It is recorded
 * as a transfer between two of the user's accounts, never as an expense.
 */
export class RecordContributionDto {
  @Matches(/^[1-9]\d{0,17}$/, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  amount!: string;

  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency!: string;

  /** Where the money came from, e.g. the user's bank or MoMo account. */
  @IsUUID()
  sourceAccountId!: string;

  /** Where it is kept, e.g. the user's savings account. */
  @IsUUID()
  destinationAccountId!: string;

  /** When it was moved (ISO 8601); defaults to now. */
  @IsOptional()
  @IsDateString({ strict: true })
  contributedAt?: string;
}
