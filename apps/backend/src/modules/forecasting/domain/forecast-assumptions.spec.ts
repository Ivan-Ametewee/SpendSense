import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ASSUMPTIONS,
  deserializeAssumptions,
  meetsConfidence,
  serializeAssumptions,
} from './forecast-assumptions.js';

describe('assumptions', () => {
  it('defaults are conservative', () => {
    expect(DEFAULT_ASSUMPTIONS).toMatchObject({
      minimumIncomeConfidence: 'HIGH',
      shortfallRule: 'BELOW_SAFETY_BUFFER',
    });
  });

  it('confidence ranks LOW < MEDIUM < HIGH; unknown counts as LOW', () => {
    expect(meetsConfidence('MEDIUM', 'MEDIUM')).toBe(true);
    expect(meetsConfidence('HIGH', 'MEDIUM')).toBe(true);
    expect(meetsConfidence('LOW', 'MEDIUM')).toBe(false);
    expect(meetsConfidence(null, 'LOW')).toBe(true);
    expect(meetsConfidence(null, 'MEDIUM')).toBe(false);
  });

  it('round-trips through stored JSON', () => {
    const a = { ...DEFAULT_ASSUMPTIONS, safetyBuffer: 20_000n };
    const json = JSON.parse(JSON.stringify(serializeAssumptions(a)));
    expect(deserializeAssumptions(json)).toEqual(a);
  });
});
