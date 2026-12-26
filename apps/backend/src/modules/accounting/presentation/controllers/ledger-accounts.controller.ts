import { Controller, Get } from '@nestjs/common';
import { CurrentUserId } from '../../../../common/decorators/current-user.decorator.js';
import { ok } from '../../../../common/http/api-response.js';
import { LedgerAccountsService } from '../../application/services/ledger-accounts.service.js';

@Controller('ledger-accounts')
export class LedgerAccountsController {
  constructor(private readonly ledgerAccounts: LedgerAccountsService) {}

  /** The caller's chart of accounts (small and bounded: not paginated). */
  @Get()
  async list(@CurrentUserId() userId: string) {
    return ok(await this.ledgerAccounts.list(userId));
  }
}
