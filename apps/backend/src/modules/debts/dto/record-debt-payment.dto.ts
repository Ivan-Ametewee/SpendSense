import { IsDateString, IsOptional, IsUUID, Matches } from 'class-validator';

const MINOR_UNITS = /^[1-9]\d{0,17}$/;
const MINOR_UNITS_OR_ZERO = /^(0|[1-9]\d{0,17})$/;

/** A repayment, paid or received (api-specification.md §14.5). */
export class RecordDebtPaymentDto {
  /** The whole payment, including any interest and fees. */
  @Matches(MINOR_UNITS, {
    message: 'Enter an amount greater than zero, in whole minor units.',
  })
  amount!: string;

  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  currency!: string;

  /** Paid from (money owed) or received into (money lent). */
  @IsUUID()
  accountId!: string;

  /** When it was paid (ISO 8601); defaults to now. */
  @IsOptional()
  @IsDateString({ strict: true })
  paymentDate?: string;

  /** Part of `amount` that is interest. Default 0. */
  @IsOptional()
  @Matches(MINOR_UNITS_OR_ZERO, {
    message: 'Enter interest in whole minor units.',
  })
  interestAmount?: string;

  /** Part of `amount` that is fees. Default 0. */
  @IsOptional()
  @Matches(MINOR_UNITS_OR_ZERO, { message: 'Enter fees in whole minor units.' })
  feeAmount?: string;
}
