import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { formatDateOnly } from '../../common/validation/date-only.js';
import { AllowanceService } from './allowance.service.js';
import { serializeAssumptions } from './domain/forecast-assumptions.js';
import { AllowanceQuery } from './dto/allowance.query.js';

@Controller('cash-flow')
export class AllowanceController {
  constructor(private readonly allowances: AllowanceService) {}

  /**
   * A planning guideline, not a guarantee (spec §16.5). recommendedAmount
   * is null when there is not enough data to suggest one.
   */
  @Get('allowance')
  async get(@CurrentUserId() userId: string, @Query() query: AllowanceQuery) {
    const a = await this.allowances.allowance(userId, query.period ?? 'DAILY');
    const o = a.outcome;
    const calculated = o.status !== 'INSUFFICIENT_DATA';
    return ok({
      currency: a.currency,
      recommendedAmount: calculated ? o.recommendedAmount.toString() : null,
      period: a.period,
      validUntil: calculated ? formatDateOnly(o.nextCriticalDate) : null,
      nextCriticalDate: calculated ? formatDateOnly(o.nextCriticalDate) : null,
      safetyBuffer: a.safetyBuffer.toString(),
      calculationStatus: o.status,
      ...(calculated
        ? { discretionaryFunds: o.discretionaryFunds.toString(), days: o.days }
        : { reason: o.reason }),
      horizonDays: a.horizonDays,
      assumptions: serializeAssumptions(a.assumptions),
    });
  }
}
