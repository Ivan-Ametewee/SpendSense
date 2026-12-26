import { describe, expect, it } from 'vitest';
import { effectiveConfidence, INCOME_CONFIDENCE } from './income-confidence.js';

const today = new Date('2027-01-10T00:00:00Z');
const later = new Date('2027-01-15T00:00:00Z');
const c = (
  status: string,
  confidence: 'LOW' | 'MEDIUM' | 'HIGH' | null,
  date = later,
) => effectiveConfidence({ status: status as never, confidence, date }, today);

describe('income confidence (5.4.1)', () => {
  it('describes every level', () => {
    expect(Object.keys(INCOME_CONFIDENCE).sort()).toEqual([
      'HIGH',
      'LOW',
      'MEDIUM',
    ]);
  });

  it('expected income keeps its stated confidence', () => {
    expect(c('EXPECTED', 'HIGH')).toBe('HIGH');
    expect(c('EXPECTED', 'MEDIUM')).toBe('MEDIUM');
    expect(c('EXPECTED', null)).toBe('LOW');
  });

  it('confirmed income is HIGH', () => {
    expect(c('CONFIRMED', 'LOW')).toBe('HIGH');
  });

  it('delayed income drops one level', () => {
    expect(c('DELAYED', 'HIGH')).toBe('MEDIUM');
    expect(c('DELAYED', 'MEDIUM')).toBe('LOW');
    expect(c('DELAYED', 'LOW')).toBe('LOW');
  });

  it('overdue or past-date income is LOW, even if confirmed', () => {
    expect(c('OVERDUE', 'HIGH')).toBe('LOW');
    expect(c('EXPECTED', 'HIGH', new Date('2027-01-09T00:00:00Z'))).toBe('LOW');
    expect(c('CONFIRMED', 'HIGH', new Date('2027-01-01T00:00:00Z'))).toBe(
      'LOW',
    );
  });

  it('income due today is not yet late', () => {
    expect(c('EXPECTED', 'HIGH', today)).toBe('HIGH');
  });
});
