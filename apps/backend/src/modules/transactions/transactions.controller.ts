import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { paginated } from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import {
  CreateTransactionDto,
  CreateTransferDto,
} from './dto/create-transaction.dto.js';
import { ListTransactionsQuery } from './dto/list-transactions.query.js';
import {
  CorrectTransactionDto,
  ReverseTransactionDto,
} from './dto/reverse-transaction.dto.js';
import { TransactionsService } from './transactions.service.js';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  /** Send `Idempotency-Key` so a retried request is never recorded twice. */
  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Body() body: CreateTransactionDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return ok(await this.transactions.create(userId, body, idempotencyKey));
  }

  @Post('transfers')
  async transfer(
    @CurrentUserId() userId: string,
    @Body() body: CreateTransferDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return ok(
      await this.transactions.createTransfer(userId, body, idempotencyKey),
    );
  }

  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Query() query: ListTransactionsQuery,
  ) {
    return paginated(await this.transactions.list(userId, query));
  }

  @Get(':transactionId')
  async get(
    @CurrentUserId() userId: string,
    @Param('transactionId', ParseIdPipe) transactionId: string,
  ) {
    return ok(await this.transactions.get(userId, transactionId));
  }

  @Post(':transactionId/reverse')
  async reverse(
    @CurrentUserId() userId: string,
    @Param('transactionId', ParseIdPipe) transactionId: string,
    @Body() body: ReverseTransactionDto,
  ) {
    return ok(
      await this.transactions.reverse(userId, transactionId, body.reason),
    );
  }

  @Post(':transactionId/correct')
  async correct(
    @CurrentUserId() userId: string,
    @Param('transactionId', ParseIdPipe) transactionId: string,
    @Body() body: CorrectTransactionDto,
  ) {
    return ok(await this.transactions.correct(userId, transactionId, body));
  }

  /** Drafts only; posted transactions are corrected by reversal. */
  @Delete(':transactionId')
  async remove(
    @CurrentUserId() userId: string,
    @Param('transactionId', ParseIdPipe) transactionId: string,
  ) {
    return ok(await this.transactions.remove(userId, transactionId));
  }
}
