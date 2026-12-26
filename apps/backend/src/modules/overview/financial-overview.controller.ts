import { Controller, Get, HttpStatus, Query } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { ok } from '../../common/http/api-response.js';
import { parseDateOnly } from '../../common/validation/date-only.js';
import { daysPeriod, monthPeriod, type Period } from './domain/period.js';
import {
  BreakdownQuery,
  OverviewQuery,
  SummaryQuery,
} from './dto/overview.query.js';
import { FinancialOverviewService } from './financial-overview.service.js';
import {
  toBreakdownView,
  toFinancialOverviewView,
  toPeriodSummaryView,
} from './financial-overview.view.js';

@Controller('financial-overview')
export class FinancialOverviewController {
  constructor(private readonly overview: FinancialOverviewService) {}

  /**
   * The user's complete financial position (spec §15.1). With startDate and
   * endDate (inclusive days), also that range's income and expenses.
   */
  @Get()
  async get(@CurrentUserId() userId: string, @Query() query: OverviewQuery) {
    return ok(
      toFinancialOverviewView(
        await this.overview.overview(userId, { range: dateRange(query) }),
      ),
    );
  }

  /**
   * Income or expenses by category (§15.3). Defaults: EXPENSE, this month.
   */
  @Get('breakdown')
  async breakdown(
    @CurrentUserId() userId: string,
    @Query() query: BreakdownQuery,
  ) {
    const type = query.type ?? 'EXPENSE';
    const period = dateRange(query) ?? monthPeriod(new Date());
    return ok(
      toBreakdownView(
        type,
        period,
        await this.overview.breakdown(userId, type, period),
      ),
    );
  }

  /** This week, month, quarter or year against the previous one (§15.2). */
  @Get('summary')
  async summary(@CurrentUserId() userId: string, @Query() query: SummaryQuery) {
    return ok(
      toPeriodSummaryView(
        await this.overview.periodSummary(userId, query.period ?? 'MONTH'),
      ),
    );
  }
}

/** Both dates or neither; the start must not be after the end. */
export function dateRange(query: {
  startDate?: string;
  endDate?: string;
}): Period | undefined {
  if (!query.startDate && !query.endDate) return undefined;
  if (!query.startDate || !query.endDate) {
    throw rangeError('Give both startDate and endDate, or neither.');
  }
  const start = parseDateOnly(query.startDate);
  const end = parseDateOnly(query.endDate);
  if (start > end) {
    throw rangeError(
      'Choose a valid date range: the start must not be after the end.',
    );
  }
  return daysPeriod(start, end);
}

function rangeError(message: string) {
  return new AppException(
    ErrorCode.VALIDATION_ERROR,
    message,
    HttpStatus.BAD_REQUEST,
    [{ field: 'startDate', message }],
  );
}
