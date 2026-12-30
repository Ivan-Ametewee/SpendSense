import { backgroundJobsEnabled, queuePrefix } from './queue.constants.js';

const url = 'rediss://example.upstash.io:6379';

describe('backgroundJobsEnabled', () => {
  it('is off without REDIS_URL, even when asked for', () => {
    expect(
      backgroundJobsEnabled({
        NODE_ENV: 'production',
        BACKGROUND_JOBS: 'true',
      }),
    ).toBe(false);
  });

  it('is on by default only in production', () => {
    expect(
      backgroundJobsEnabled({ REDIS_URL: url, NODE_ENV: 'production' }),
    ).toBe(true);
    expect(
      backgroundJobsEnabled({ REDIS_URL: url, NODE_ENV: 'development' }),
    ).toBe(false);
    expect(backgroundJobsEnabled({ REDIS_URL: url, NODE_ENV: 'test' })).toBe(
      false,
    );
  });

  it('follows BACKGROUND_JOBS when set', () => {
    expect(
      backgroundJobsEnabled({
        REDIS_URL: url,
        NODE_ENV: 'development',
        BACKGROUND_JOBS: 'true',
      }),
    ).toBe(true);
    expect(
      backgroundJobsEnabled({
        REDIS_URL: url,
        NODE_ENV: 'production',
        BACKGROUND_JOBS: 'false',
      }),
    ).toBe(false);
  });
});

describe('queuePrefix', () => {
  it('separates environments', () => {
    expect(queuePrefix({ NODE_ENV: 'production' })).toBe(
      'spendsense-production',
    );
    expect(queuePrefix({})).toBe('spendsense-development');
  });
});
