import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { CreateSavingsGoalDto } from './dto/create-savings-goal.dto.js';
import { ListSavingsGoalsQuery } from './dto/list-savings-goals.query.js';
import { SavingsGoalsService } from './savings-goals.service.js';

@Controller('savings-goals')
export class SavingsGoalsController {
  constructor(private readonly goals: SavingsGoalsService) {}

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Body() body: CreateSavingsGoalDto,
  ) {
    return ok(await this.goals.create(userId, body));
  }

  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Query() query: ListSavingsGoalsQuery,
  ) {
    return ok(await this.goals.list(userId, query));
  }

  @Get(':goalId')
  async get(
    @CurrentUserId() userId: string,
    @Param('goalId', ParseIdPipe) goalId: string,
  ) {
    return ok(await this.goals.get(userId, goalId));
  }
}
