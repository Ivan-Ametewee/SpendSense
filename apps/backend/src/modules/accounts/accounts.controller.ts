import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { paginated } from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { AccountsService } from './accounts.service.js';
import { CreateAccountDto } from './dto/create-account.dto.js';
import { ListAccountsQuery } from './dto/list-accounts.query.js';
import { AccountHistoryQuery } from './dto/account-history.query.js';
import { UpdateAccountDto } from './dto/update-account.dto.js';

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Body() body: CreateAccountDto,
  ) {
    return ok(await this.accounts.create(userId, body));
  }

  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Query() query: ListAccountsQuery,
  ) {
    return ok(await this.accounts.list(userId, query));
  }

  @Get(':accountId')
  async get(
    @CurrentUserId() userId: string,
    @Param('accountId', ParseIdPipe) accountId: string,
  ) {
    return ok(await this.accounts.get(userId, accountId));
  }

  @Patch(':accountId')
  async update(
    @CurrentUserId() userId: string,
    @Param('accountId', ParseIdPipe) accountId: string,
    @Body() body: UpdateAccountDto,
  ) {
    return ok(await this.accounts.update(userId, accountId, body));
  }

  @Get(':accountId/transactions')
  async history(
    @CurrentUserId() userId: string,
    @Param('accountId', ParseIdPipe) accountId: string,
    @Query() query: AccountHistoryQuery,
  ) {
    return paginated(await this.accounts.history(userId, accountId, query));
  }
}
