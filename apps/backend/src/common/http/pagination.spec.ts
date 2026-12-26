import { AppException } from '../exceptions/app.exception.js';
import { decodeCursor, encodeCursor, toPage } from './pagination.js';

describe('cursor pagination', () => {
  const at = new Date('2026-12-26T10:00:00.123Z');
  const id = crypto.randomUUID();

  it('round-trips a cursor', () => {
    expect(decodeCursor(encodeCursor({ at, id }))).toEqual({ at, id });
  });

  it('produces an opaque, URL-safe cursor', () => {
    expect(encodeCursor({ at, id })).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it.each([
    'garbage',
    Buffer.from('{"t":"nope","i":"x"}').toString('base64url'),
    Buffer.from('{"t":"2026-01-01T00:00:00Z"}').toString('base64url'),
  ])('rejects an invalid cursor %j (400)', (raw) => {
    expect(() => decodeCursor(raw)).toThrow(AppException);
  });

  it('pages rows fetched with limit + 1', () => {
    const rows = [1, 2, 3].map((n) => ({ n, at, id: `id-${n}` }));
    const page = toPage(rows, 2, (r) => r);
    expect(page.data.map((r) => r.n)).toEqual([1, 2]);
    expect(page.pagination).toMatchObject({ limit: 2, hasMore: true });
    expect(decodeCursor(page.pagination.nextCursor!).id).toBe('id-2');
  });

  it('marks the last page', () => {
    const page = toPage([{ at, id }], 2, (r) => r);
    expect(page.pagination).toEqual({
      limit: 2,
      hasMore: false,
      nextCursor: null,
    });
  });
});
