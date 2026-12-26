import { describe, expect, it } from 'vitest';
import { nextForecastVersion } from './forecast-version.js';

describe('nextForecastVersion', () => {
  it('starts at 1 and increments', () => {
    expect(nextForecastVersion(null)).toBe(1);
    expect(nextForecastVersion(3)).toBe(4);
  });
});
