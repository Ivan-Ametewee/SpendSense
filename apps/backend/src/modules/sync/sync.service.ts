import { HttpStatus, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { flattenValidationErrors } from '../../app.setup.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { CreateTransactionDto } from '../transactions/dto/create-transaction.dto.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import { PushSyncDto, SyncOperationDto } from './dto/push-sync.dto.js';

/**
 * SYNCED: applied (or already applied: retries are idempotent).
 * CONFLICT: the server's records no longer match what the device knew,
 * e.g. the account was archived. The user decides (Task 14.3.9).
 * FAILED: the operation itself is invalid; retrying won't help.
 * RETRY: the server couldn't process it now; send it again later.
 */
export type SyncStatus = 'SYNCED' | 'CONFLICT' | 'FAILED' | 'RETRY';

export interface SyncResult {
  operationId: string | null;
  status: SyncStatus;
  serverEntityId?: string;
  serverVersion?: number;
  error?: { code: string; message: string; details?: unknown[] };
}

const VALIDATION = {
  whitelist: true,
  forbidNonWhitelisted: true,
} as const;

/** Errors that mean the records changed since the device went offline. */
const CONFLICT_STATUSES: number[] = [
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.UNPROCESSABLE_ENTITY,
];

@Injectable()
export class SyncService {
  constructor(private readonly transactions: TransactionsService) {}

  /** Task 14.3.5: applies each operation on its own, in order. */
  async push(userId: string, body: PushSyncDto) {
    const results: SyncResult[] = [];
    for (const raw of body.operations) {
      results.push(await this.apply(userId, raw));
    }
    const count = (s: SyncStatus) =>
      results.filter((r) => r.status === s).length;
    return {
      results,
      summary: {
        received: results.length,
        synced: count('SYNCED'),
        failed: count('FAILED'),
        conflicts: count('CONFLICT'),
        retry: count('RETRY'),
      },
    };
  }

  private async apply(
    userId: string,
    raw: Record<string, unknown>,
  ): Promise<SyncResult> {
    const operationId =
      typeof raw.operationId === 'string' ? raw.operationId : null;
    const op = plainToInstance(SyncOperationDto, raw);
    const opErrors = await validate(op, VALIDATION);
    if (opErrors.length > 0) {
      return invalid(operationId, flattenValidationErrors(opErrors));
    }
    const payload = plainToInstance(CreateTransactionDto, op.payload);
    const payloadErrors = await validate(payload, VALIDATION);
    if (payloadErrors.length > 0) {
      return invalid(
        operationId,
        flattenValidationErrors(payloadErrors, 'payload'),
      );
    }
    try {
      const created = await this.transactions.create(
        userId,
        payload,
        op.idempotencyKey ?? op.operationId,
      );
      return {
        operationId,
        status: 'SYNCED',
        serverEntityId: created.id,
        serverVersion: 1,
      };
    } catch (error) {
      if (!(error instanceof AppException)) {
        return {
          operationId,
          status: 'RETRY',
          error: {
            code: ErrorCode.INTERNAL_SERVER_ERROR,
            message: 'This change could not be processed now. Try again.',
          },
        };
      }
      const status = error.getStatus();
      return {
        operationId,
        status: CONFLICT_STATUSES.includes(status)
          ? 'CONFLICT'
          : status >= 500
            ? 'RETRY'
            : 'FAILED',
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      };
    }
  }
}

function invalid(operationId: string | null, details: unknown[]): SyncResult {
  return {
    operationId,
    status: 'FAILED',
    error: {
      code: ErrorCode.VALIDATION_ERROR,
      message: 'The supplied information is invalid.',
      details,
    },
  };
}
