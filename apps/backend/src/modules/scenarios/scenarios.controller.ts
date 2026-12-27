import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { CreateScenarioDto } from './dto/create-scenario.dto.js';
import { toScenarioView } from './scenario.view.js';
import { ScenariosService } from './scenarios.service.js';

/** Financial time travel (spec §17). Hypothetical only. */
@Controller('scenarios')
export class ScenariosController {
  constructor(private readonly scenarios: ScenariosService) {}

  /** Saves a scenario (§17.3). */
  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Body() body: CreateScenarioDto,
  ) {
    return ok(toScenarioView(await this.scenarios.create(userId, body)));
  }
}
