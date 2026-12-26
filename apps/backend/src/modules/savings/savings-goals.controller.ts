import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { CreateSavingsGoalDto } from './dto/create-savings-goal.dto.js';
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
}
