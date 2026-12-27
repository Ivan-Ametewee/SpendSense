import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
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

  /** Saved scenarios (§17.4). */
  @Get()
  async list(@CurrentUserId() userId: string) {
    return ok((await this.scenarios.list(userId)).map(toScenarioView));
  }

  /** One scenario (§17.5). */
  @Get(':scenarioId')
  async get(
    @CurrentUserId() userId: string,
    @Param('scenarioId', ParseIdPipe) scenarioId: string,
  ) {
    return ok(toScenarioView(await this.scenarios.get(userId, scenarioId)));
  }
}
