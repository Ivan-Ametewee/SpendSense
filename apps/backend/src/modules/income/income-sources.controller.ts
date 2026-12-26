import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { CreateIncomeSourceDto } from './dto/create-income-source.dto.js';
import { ListIncomeSourcesQuery } from './dto/list-income-sources.query.js';
import { IncomeSourcesService } from './income-sources.service.js';

@Controller('income')
export class IncomeSourcesController {
  constructor(private readonly incomeSources: IncomeSourcesService) {}

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Body() body: CreateIncomeSourceDto,
  ) {
    return ok(await this.incomeSources.create(userId, body));
  }

  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Query() query: ListIncomeSourcesQuery,
  ) {
    return ok(await this.incomeSources.list(userId, query));
  }

  @Get(':incomeSourceId')
  async get(
    @CurrentUserId() userId: string,
    @Param('incomeSourceId', ParseIdPipe) incomeSourceId: string,
  ) {
    return ok(await this.incomeSources.get(userId, incomeSourceId));
  }
}
