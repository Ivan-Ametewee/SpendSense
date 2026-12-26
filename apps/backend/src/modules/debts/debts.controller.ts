import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { DebtPaymentsService } from './debt-payments.service.js';
import { DebtsService } from './debts.service.js';
import { CreateDebtDto } from './dto/create-debt.dto.js';
import { ListDebtsQuery } from './dto/list-debts.query.js';
import { RecordDebtPaymentDto } from './dto/record-debt-payment.dto.js';
import { UpdateDebtDto } from './dto/update-debt.dto.js';

@Controller('debts')
export class DebtsController {
  constructor(
    private readonly debts: DebtsService,
    private readonly payments: DebtPaymentsService,
  ) {}

  @Post()
  async create(@CurrentUserId() userId: string, @Body() body: CreateDebtDto) {
    return ok(await this.debts.create(userId, body));
  }

  @Get()
  async list(@CurrentUserId() userId: string, @Query() query: ListDebtsQuery) {
    return ok(await this.debts.list(userId, query));
  }

  @Get(':debtId')
  async get(
    @CurrentUserId() userId: string,
    @Param('debtId', ParseIdPipe) debtId: string,
  ) {
    return ok(await this.debts.get(userId, debtId));
  }

  @Patch(':debtId')
  async update(
    @CurrentUserId() userId: string,
    @Param('debtId', ParseIdPipe) debtId: string,
    @Body() body: UpdateDebtDto,
  ) {
    return ok(await this.debts.update(userId, debtId, body));
  }

  /** Records a repayment; send Idempotency-Key for safe retries. */
  @Post(':debtId/payments')
  async pay(
    @CurrentUserId() userId: string,
    @Param('debtId', ParseIdPipe) debtId: string,
    @Body() body: RecordDebtPaymentDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return ok(await this.payments.record(userId, debtId, body, idempotencyKey));
  }
}
