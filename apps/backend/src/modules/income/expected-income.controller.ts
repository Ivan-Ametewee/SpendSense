import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { CreateExpectedIncomeDto } from './dto/create-expected-income.dto.js';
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
}
