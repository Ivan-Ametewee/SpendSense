import type { ErrorDetail } from '../../../common/exceptions/app.exception.js';

/** A journal entry broke an accounting rule (→ ACCOUNTING_VALIDATION_FAILED). */
export class AccountingValidationError extends Error {
  constructor(
    message: string,
    readonly details: ErrorDetail[] = [],
  ) {
    super(message);
  }
}
