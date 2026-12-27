import { describe, expect, it } from 'vitest';
import { baselineDifferences } from './scenario-comparison.js';

const r = (scenarioId: string, snapshotId = 's1', horizonDays = 30) => ({
  scenarioId,
  snapshotId,
  horizonDays,
});

describe('baselineDifferences', () => {
  it('nothing differs on one snapshot and horizon', () => {
    expect(baselineDifferences([r('a'), r('b')])).toEqual([]);
  });

  it('names differing snapshots and horizons', () => {
    expect(baselineDifferences([r('a'), r('b', 's2', 14)])).toEqual([
      {
        field: 'snapshotId',
        message:
          'The scenarios use different snapshots (a: s1; b: s2). Recalculate them on a fresh snapshot first.',
      },
      {
        field: 'horizonDays',
        message: 'The scenarios use different horizons (a: 30; b: 14).',
      },
    ]);
  });
});
