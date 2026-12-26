import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { CreateIncomeSourceDto } from './dto/create-income-source.dto.js';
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
}
