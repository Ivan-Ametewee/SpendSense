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
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { DebtsService } from './debts.service.js';
import { CreateDebtDto } from './dto/create-debt.dto.js';
import { ListDebtsQuery } from './dto/list-debts.query.js';
import { UpdateDebtDto } from './dto/update-debt.dto.js';

@Controller('debts')
export class DebtsController {
  constructor(private readonly debts: DebtsService) {}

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
}
