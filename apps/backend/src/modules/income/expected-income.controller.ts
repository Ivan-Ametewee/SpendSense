import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { paginated } from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { CreateExpectedIncomeDto } from './dto/create-expected-income.dto.js';
import { ListExpectedIncomeQuery } from './dto/list-expected-income.query.js';
import { ReceiveExpectedIncomeDto } from './dto/receive-expected-income.dto.js';
import { UpdateExpectedIncomeDto } from './dto/update-expected-income.dto.js';
import { ExpectedIncomeService } from './expected-income.service.js';

@Controller('expected-income')
export class ExpectedIncomeController {
  constructor(private readonly expectedIncome: ExpectedIncomeService) {}

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Body() body: CreateExpectedIncomeDto,
  ) {
    return ok(await this.expectedIncome.create(userId, body));
  }

  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Query() query: ListExpectedIncomeQuery,
  ) {
    return paginated(await this.expectedIncome.list(userId, query));
  }

  @Patch(':expectedIncomeId')
  async update(
    @CurrentUserId() userId: string,
    @Param('expectedIncomeId', ParseIdPipe) expectedIncomeId: string,
    @Body() body: UpdateExpectedIncomeDto,
  ) {
    return ok(await this.expectedIncome.update(userId, expectedIncomeId, body));
  }

  /** Keeps the record as CANCELLED (no deletion). */
  @Post(':expectedIncomeId/cancel')
  @HttpCode(200)
  async cancel(
    @CurrentUserId() userId: string,
    @Param('expectedIncomeId', ParseIdPipe) expectedIncomeId: string,
  ) {
    return ok(await this.expectedIncome.cancel(userId, expectedIncomeId));
  }

  /** Records the actual income; send Idempotency-Key for safe retries. */
  @Post(':expectedIncomeId/receive')
  async receive(
    @CurrentUserId() userId: string,
    @Param('expectedIncomeId', ParseIdPipe) expectedIncomeId: string,
    @Body() body: ReceiveExpectedIncomeDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return ok(
      await this.expectedIncome.receive(
        userId,
        expectedIncomeId,
        body,
        idempotencyKey,
      ),
    );
  }
}
