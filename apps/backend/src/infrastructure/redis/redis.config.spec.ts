import { redisOptionsFromUrl } from './redis.config.js';

describe('redisOptionsFromUrl', () => {
  it('reads a TLS Upstash-style URL', () => {
    expect(
      redisOptionsFromUrl('rediss://default:s%40cret@example.upstash.io:6380'),
    ).toEqual({
      host: 'example.upstash.io',
      port: 6380,
      username: 'default',
      password: 's@cret',
      tls: {},
      maxRetriesPerRequest: null,
    });
  });

  it('reads a plain local URL with a database number and no TLS', () => {
    expect(redisOptionsFromUrl('redis://localhost/2')).toEqual({
      host: 'localhost',
      port: 6379,
      db: 2,
      maxRetriesPerRequest: null,
    });
  });

  it('refuses other protocols', () => {
    expect(() => redisOptionsFromUrl('http://localhost:6379')).toThrow(
      'REDIS_URL must start with redis:// or rediss://',
    );
  });
});
