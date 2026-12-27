import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import type { TransactionsService } from '../transactions/transactions.service.js';
import { SyncService } from './sync.service.js';

const OP = '6f9619ff-8b86-4d01-b42d-00cf4fc964ff';
const OP2 = '7f9619ff-8b86-4d01-b42d-00cf4fc964ff';
const ACCOUNT = '8f9619ff-8b86-4d01-b42d-00cf4fc964ff';

const payload = {
  accountId: ACCOUNT,
  type: 'EXPENSE',
  amount: '15000',
  currency: 'GHS',
  description: 'Transport',
  transactionDate: '2026-12-19T10:30:00Z',
};
const op = (over: object = {}) => ({
  operationId: OP,
  type: 'CREATE_TRANSACTION',
  payload,
  ...over,
});

function setup(create = vi.fn().mockResolvedValue({ id: 'tx1' })) {
  const service = new SyncService({
    create,
  } as unknown as TransactionsService);
  return { service, create };
}

const push = (s: SyncService, operations: Record<string, unknown>[]) =>
  s.push('user1', { deviceId: OP, operations });

describe('SyncService.push (Tasks 14.3.4-14.3.5, 14.3.9)', () => {
  it('creates the transaction with the operation id as idempotency key', async () => {
    const { service, create } = setup();
    const r = await push(service, [op()]);
    expect(create).toHaveBeenCalledWith(
      'user1',
      expect.objectContaining({ amount: '15000', type: 'EXPENSE' }),
      OP,
    );
    expect(r.results).toEqual([
      {
        operationId: OP,
        status: 'SYNCED',
        serverEntityId: 'tx1',
        serverVersion: 1,
      },
    ]);
    expect(r.summary).toEqual({
      received: 1,
      synced: 1,
      failed: 0,
      conflicts: 0,
      retry: 0,
    });
  });

  it('uses a given idempotency key', async () => {
    const { service, create } = setup();
    await push(service, [op({ idempotencyKey: 'key-1' })]);
    expect(create.mock.calls[0][2]).toBe('key-1');
  });

  it('one invalid operation does not stop the others', async () => {
    const { service, create } = setup();
    const r = await push(service, [
      op({ payload: { ...payload, amount: '-5' } }),
      op({ operationId: OP2 }),
      { type: 'CREATE_TRANSACTION' },
      op({ operationId: OP2, type: 'DELETE_EVERYTHING' }),
      op({ operationId: OP2, payload: { ...payload, extra: 1 } }),
    ]);
    expect(r.results.map((x) => x.status)).toEqual([
      'FAILED',
      'SYNCED',
      'FAILED',
      'FAILED',
      'FAILED',
    ]);
    expect(r.results[0].error?.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'payload.amount' }),
      ]),
    );
    expect(r.results[2].operationId).toBeNull();
    expect(create).toHaveBeenCalledTimes(1);
    expect(r.summary).toMatchObject({ received: 5, synced: 1, failed: 4 });
  });

  it.each([
    [ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND],
    [ErrorCode.ACCOUNT_INACTIVE, HttpStatus.UNPROCESSABLE_ENTITY],
    [ErrorCode.IDEMPOTENCY_KEY_REUSED, HttpStatus.CONFLICT],
  ])('reports %s as a conflict', async (code, status) => {
    const { service } = setup(
      vi.fn().mockRejectedValue(new AppException(code, 'Changed.', status)),
    );
    const r = await push(service, [op()]);
    expect(r.results[0]).toMatchObject({
      status: 'CONFLICT',
      error: { code, message: 'Changed.' },
    });
    expect(r.summary.conflicts).toBe(1);
  });

  it('other client errors fail; server errors are retried', async () => {
    const create = vi
      .fn()
      .mockRejectedValueOnce(
        new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Bad.',
          HttpStatus.BAD_REQUEST,
        ),
      )
      .mockRejectedValueOnce(new Error('connection reset'))
      .mockRejectedValueOnce(
        new AppException(
          ErrorCode.INTERNAL_SERVER_ERROR,
          'Oops.',
          HttpStatus.SERVICE_UNAVAILABLE,
        ),
      );
    const { service } = setup(create);
    const r = await push(service, [op(), op({ operationId: OP2 }), op()]);
    expect(r.results.map((x) => x.status)).toEqual([
      'FAILED',
      'RETRY',
      'RETRY',
    ]);
    expect(r.results[1].error?.message).not.toContain('connection reset');
  });
});
