import { describe, expect, it, vi } from 'vitest';
import type { AffordabilityService } from '../../../affordability/affordability.service.js';
import type { ForecastService } from '../../../forecasting/forecast.service.js';
import type { FinancialOverviewService } from '../../../overview/financial-overview.service.js';
import {
  affordabilityTool,
  cashFlowForecastTool,
  financialOverviewTool,
  spendingAnalysisTool,
} from './financial-tools.js';
import { ToolRegistry } from './tool-registry.js';

const overview = {
  overview: vi.fn(),
  breakdown: vi.fn(),
  periodSummary: vi.fn(),
} as unknown as FinancialOverviewService;
const generate = vi.fn();
const forecasts = { generate } as unknown as ForecastService;
const assess = vi.fn();
const affordability = { assess } as unknown as AffordabilityService;
const registry = new ToolRegistry([
  financialOverviewTool(overview),
  spendingAnalysisTool(overview),
  cashFlowForecastTool(forecasts),
  affordabilityTool(affordability),
]);

describe('financial tools (8.3.2-8.3.5)', () => {
  it('registers the tools by name', () => {
    expect(registry.names()).toEqual([
      'get_financial_overview',
      'get_spending_analysis',
      'get_cash_flow_forecast',
      'assess_affordability',
    ]);
  });

  it.each([
    ['get_financial_overview', { extra: 1 }],
    ['get_spending_analysis', { period: 'DECADE' }],
    ['get_cash_flow_forecast', { horizonDays: 45 }],
    ['assess_affordability', { purchaseAmount: '800.00' }],
    [
      'assess_affordability',
      { purchaseAmount: '80000', purchaseDate: 'tomorrow' },
    ],
    [
      'assess_affordability',
      { purchaseAmount: '80000', userId: 'someone-else' },
    ],
  ])('%s rejects %j before calling any service', async (name, args) => {
    expect(await registry.run('u1', name, args)).toMatchObject({
      status: 'INVALID_INPUT',
    });
    expect(assess).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  });

  it('passes validated input with defaults to the deterministic services', async () => {
    assess.mockRejectedValueOnce(new Error('stop'));
    await expect(
      registry.run('u1', 'assess_affordability', { purchaseAmount: '80000' }),
    ).rejects.toThrow('stop');
    expect(assess).toHaveBeenCalledWith('u1', {
      purchaseAmount: '80000',
      horizonDays: 30,
    });
    generate.mockRejectedValueOnce(new Error('stop'));
    await expect(
      registry.run('u1', 'get_cash_flow_forecast', {}),
    ).rejects.toThrow('stop');
    expect(generate).toHaveBeenCalledWith('u1', {
      horizonDays: 30,
    });
  });
});
