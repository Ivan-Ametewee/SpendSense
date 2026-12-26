import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { DebtsService } from './debts.service.js';
import { CreateDebtDto } from './dto/create-debt.dto.js';

@Controller('debts')
export class DebtsController {
  constructor(private readonly debts: DebtsService) {}

  @Post()
  async create(@CurrentUserId() userId: string, @Body() body: CreateDebtDto) {
    return ok(await this.debts.create(userId, body));
  }
}
