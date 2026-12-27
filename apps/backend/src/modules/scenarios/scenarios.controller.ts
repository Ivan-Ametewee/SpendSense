import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { CompareScenariosDto } from './dto/compare-scenarios.dto.js';
import { CreateScenarioDto } from './dto/create-scenario.dto.js';
import {
  RecalculateScenarioDto,
  ScenarioHistoryQuery,
} from './dto/scenario-history.dto.js';
import { UpdateScenarioDto } from './dto/update-scenario.dto.js';
import { ScenarioSimulationService } from './scenario-simulation.service.js';
import {
  toScenarioResultView,
  toScenarioView,
  toScenarioWithResultView,
} from './scenario.view.js';
import { ScenariosService } from './scenarios.service.js';

/** Financial time travel (spec §17). Hypothetical only. */
@Controller('scenarios')
export class ScenariosController {
  constructor(
    private readonly scenarios: ScenariosService,
    private readonly simulation: ScenarioSimulationService,
  ) {}

  /** Saves and calculates a scenario (§17.3). */
  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Body() body: CreateScenarioDto,
  ) {
    const scenario = await this.createCalculated(userId, body, true);
    return ok(toScenarioWithResultView(scenario));
  }

  /**
   * Simulates a scenario without saving it to the list (§17.1). The
   * result keeps it traceable; daily baseline and scenario balances
   * are included for charts.
   */
  @Post('simulate')
  async simulate(
    @CurrentUserId() userId: string,
    @Body() body: CreateScenarioDto,
  ) {
    const scenario = await this.createCalculated(userId, body, false);
    return ok(
      toScenarioResultView(scenario.id, scenario.results[0], { points: true }),
    );
  }

  /** Compares scenarios on one baseline (§17.7). */
  @Post('compare')
  @HttpCode(200)
  async compare(
    @CurrentUserId() userId: string,
    @Body() body: CompareScenariosDto,
  ) {
    const c = await this.scenarios.compare(userId, body.scenarioIds);
    return ok({
      ...c,
      baselineMinimumBalance: c.baselineMinimumBalance.toString(),
      comparisons: c.comparisons.map((x) => ({
        ...x,
        minimumBalance: x.minimumBalance.toString(),
        difference: x.difference.toString(),
      })),
    });
  }

  /**
   * Creates and calculates a scenario; if it cannot be simulated, nothing
   * is kept and the validation error is returned.
   */
  private async createCalculated(
    userId: string,
    body: CreateScenarioDto,
    isSaved: boolean,
  ) {
    const created = await this.scenarios.create(userId, body, isSaved);
    try {
      await this.simulation.calculate(created);
    } catch (error) {
      await this.scenarios.remove(userId, created.id);
      throw error;
    }
    return this.scenarios.get(userId, created.id);
  }

  /** Saved scenarios (§17.4). */
  @Get()
  async list(@CurrentUserId() userId: string) {
    return ok(
      (await this.scenarios.list(userId)).map(toScenarioWithResultView),
    );
  }

  /** One scenario (§17.5). */
  @Get(':scenarioId')
  async get(
    @CurrentUserId() userId: string,
    @Param('scenarioId', ParseIdPipe) scenarioId: string,
  ) {
    return ok(
      toScenarioWithResultView(await this.scenarios.get(userId, scenarioId)),
    );
  }

  @Patch(':scenarioId')
  async update(
    @CurrentUserId() userId: string,
    @Param('scenarioId', ParseIdPipe) scenarioId: string,
    @Body() body: UpdateScenarioDto,
  ) {
    return ok(
      toScenarioView(await this.scenarios.update(userId, scenarioId, body)),
    );
  }

  /** Deletes a saved scenario; real records are untouched (§17.8). */
  @Delete(':scenarioId')
  async remove(
    @CurrentUserId() userId: string,
    @Param('scenarioId', ParseIdPipe) scenarioId: string,
  ) {
    return ok(await this.scenarios.remove(userId, scenarioId));
  }

  /** A scenario's results, newest first; each names its snapshot. */
  @Get(':scenarioId/results')
  async results(
    @CurrentUserId() userId: string,
    @Param('scenarioId', ParseIdPipe) scenarioId: string,
    @Query() query: ScenarioHistoryQuery,
  ) {
    const results = await this.scenarios.results(
      userId,
      scenarioId,
      query.limit ?? 20,
    );
    return ok(results.map((r) => toScenarioResultView(scenarioId, r)));
  }

  /**
   * Recalculates a scenario (§17.6), on a fresh snapshot when asked.
   * Earlier results stay, each with the snapshot it used.
   */
  @Post(':scenarioId/recalculate')
  @HttpCode(200)
  async recalculate(
    @CurrentUserId() userId: string,
    @Param('scenarioId', ParseIdPipe) scenarioId: string,
    @Body() body: RecalculateScenarioDto,
  ) {
    const scenario = body.refreshSnapshot
      ? await this.scenarios.refreshSnapshot(userId, scenarioId)
      : await this.scenarios.get(userId, scenarioId);
    const result = await this.simulation.calculate(scenario);
    return ok(toScenarioResultView(scenarioId, result, { points: true }));
  }
}
