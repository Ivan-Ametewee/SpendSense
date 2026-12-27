import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export const MAX_SYNC_OPERATIONS = 100;

export const SYNC_OPERATION_TYPES = ['CREATE_TRANSACTION'] as const;
export type SyncOperationType = (typeof SYNC_OPERATION_TYPES)[number];

/**
 * POST /sync/push (spec §22.1). Operations are only checked to be objects
 * here; each is validated on its own so one bad operation doesn't stop
 * the others.
 */
export class PushSyncDto {
  @IsUUID('all', { message: 'deviceId must be an id.' })
  deviceId!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Send at least one operation.' })
  @ArrayMaxSize(MAX_SYNC_OPERATIONS, {
    message: `Send at most ${MAX_SYNC_OPERATIONS} operations at a time.`,
  })
  @IsObject({ each: true, message: 'Each operation must be an object.' })
  operations!: Record<string, unknown>[];
}

/** One queued offline change (Task 14.3.1). */
export class SyncOperationDto {
  @IsUUID('all', { message: 'operationId must be an id.' })
  operationId!: string;

  @IsIn(SYNC_OPERATION_TYPES, {
    message: `type must be one of ${SYNC_OPERATION_TYPES.join(', ')}.`,
  })
  type!: SyncOperationType;

  /** The device's id for the record; the server's id is returned. */
  @IsOptional()
  @IsUUID('all', { message: 'entityId must be an id.' })
  entityId?: string;

  /** Defaults to operationId. */
  @IsOptional()
  @IsString()
  @MaxLength(255)
  idempotencyKey?: string;

  @IsObject({ message: 'payload must be an object.' })
  payload!: Record<string, unknown>;
}
