import { createHash } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';

export const MAX_IDEMPOTENCY_KEY_LENGTH = 255;

/** Stable SHA-256 of an operation and its payload (object keys sorted). */
export function requestHash(operation: string, payload: unknown): string {
  const canonical = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(canonical)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v as Record<string, unknown>)
              .filter(([, x]) => x !== undefined)
              .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
              .map(([k, x]) => [k, canonical(x)]),
          )
        : v;
  return createHash('sha256')
    .update(JSON.stringify([operation, canonical(payload)]))
    .digest('hex');
}

/**
 * Makes a financial write safe to retry (api-specification.md §2.4).
 *
 * The key is claimed in the same database transaction as the write, together
 * with the response, so a key is either fully completed or absent. A retry
 * (or a concurrent duplicate, which waits on the unique index) replays the
 * stored response; the same key with a different payload is refused.
 */
@Injectable()
export class IdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  async run<T extends object>(
    userId: string,
    key: string,
    operation: string,
    payload: unknown,
    write: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    assertKey(key);
    const hash = requestHash(operation, payload);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const record = await tx.idempotencyRecord.create({
          data: { userId, key, operation, requestHash: hash },
        });
        const result = await write(tx);
        await tx.idempotencyRecord.update({
          where: { id: record.id },
          data: {
            responseStatus: HttpStatus.CREATED,
            responseBody: JSON.parse(
              JSON.stringify(result),
            ) as Prisma.InputJsonValue,
            resourceId: resourceIdOf(result),
            completedAt: new Date(),
          },
        });
        return result;
      });
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2002'
      ) {
        throw error;
      }
      return this.replay<T>(userId, key, hash);
    }
  }

  private async replay<T>(
    userId: string,
    key: string,
    hash: string,
  ): Promise<T> {
    const existing = await this.prisma.idempotencyRecord.findUnique({
      where: { userId_key: { userId, key } },
    });
    if (!existing || existing.requestHash !== hash) {
      throw new AppException(
        ErrorCode.IDEMPOTENCY_KEY_REUSED,
        'This request key was already used for a different operation.',
        HttpStatus.CONFLICT,
        [
          {
            field: 'Idempotency-Key',
            message: 'Use a new key for a new operation.',
          },
        ],
      );
    }
    return existing.responseBody as T;
  }
}

/** The created record's id, from `id` or `transactionId` if present. */
function resourceIdOf(result: object): string | null {
  const r = result as { id?: unknown; transactionId?: unknown };
  const id = r.id ?? r.transactionId;
  return typeof id === 'string' ? id : null;
}

function assertKey(key: string) {
  if (key.length === 0 || key.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
    throw new AppException(
      ErrorCode.VALIDATION_ERROR,
      'The Idempotency-Key header is invalid.',
      HttpStatus.BAD_REQUEST,
      [
        {
          field: 'Idempotency-Key',
          message: `Use 1-${MAX_IDEMPOTENCY_KEY_LENGTH} characters, e.g. a UUID.`,
        },
      ],
    );
  }
}
