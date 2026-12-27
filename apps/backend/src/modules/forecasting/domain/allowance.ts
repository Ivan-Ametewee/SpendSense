import type { ForecastResult } from './forecast-output.js';

/**
 * Discretionary funds (Task 5.5.1): what can be spent over the forecast
 * without any projected day dropping below the safety buffer. Spending now
 * lowers every later balance by the same amount, so it is the lowest
 * projected balance minus the buffer, never negative.
 */
export function discretionaryFunds(
  result: Pick<ForecastResult, 'lowestProjectedBalance'>,
  safetyBuffer: bigint,
): bigint {
  const funds = result.lowestProjectedBalance - safetyBuffer;
  return funds > 0n ? funds : 0n;
}
