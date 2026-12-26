import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import {
  CreateTransactionDto,
  CreateTransferDto,
} from './dto/create-transaction.dto.js';
import { TransactionsService } from './transactions.service.js';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Body() body: CreateTransactionDto,
  ) {
    return ok(await this.transactions.create(userId, body));
  }

  @Post('transfers')
  async transfer(
    @CurrentUserId() userId: string,
    @Body() body: CreateTransferDto,
  ) {
    return ok(await this.transactions.createTransfer(userId, body));
  }
}
