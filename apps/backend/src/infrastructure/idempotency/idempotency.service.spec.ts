import { requestHash } from './idempotency.service.js';

describe('requestHash', () => {
  it('ignores key order and undefined fields', () => {
    expect(requestHash('op', { a: 1, b: { c: 2, d: 3 }, e: undefined })).toBe(
      requestHash('op', { b: { d: 3, c: 2 }, a: 1 }),
    );
  });

  it('differs by payload and by operation', () => {
    const base = requestHash('op', { amount: '100' });
    expect(requestHash('op', { amount: '101' })).not.toBe(base);
    expect(requestHash('other', { amount: '100' })).not.toBe(base);
  });
});
