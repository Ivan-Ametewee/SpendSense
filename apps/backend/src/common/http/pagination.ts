import { HttpStatus } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AppException } from '../exceptions/app.exception.js';
import { ErrorCode } from '../exceptions/error-codes.js';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** `limit` and opaque `cursor` query parameters (api-specification.md §2.7). */
export class PaginationQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  limit?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  cursor?: string;
}

export interface Pagination {
  limit: number;
  hasMore: boolean;
  nextCursor: string | null;
}

export interface PaginatedResponse<T> {
  success: true;
  data: T[];
  pagination: Pagination;
}

export function paginated<T>(page: {
  data: T[];
  pagination: Pagination;
}): PaginatedResponse<T> {
  return { success: true, ...page };
}

/** Position after a row in a (timestamp, id) ordering. */
export interface Cursor {
  at: Date;
  id: string;
}

export function encodeCursor(c: Cursor): string {
  return Buffer.from(
    JSON.stringify({ t: c.at.toISOString(), i: c.id }),
  ).toString('base64url');
}

export function decodeCursor(raw: string): Cursor {
  try {
    const { t, i } = JSON.parse(Buffer.from(raw, 'base64url').toString()) as {
      t: unknown;
      i: unknown;
    };
    const at = new Date(t as string);
    if (typeof t !== 'string' || typeof i !== 'string' || isNaN(at.getTime())) {
      throw new Error('bad cursor');
    }
    return { at, id: i };
  } catch {
    throw new AppException(
      ErrorCode.VALIDATION_ERROR,
      'That page link is no longer valid. Start from the first page.',
      HttpStatus.BAD_REQUEST,
      [{ field: 'cursor', message: 'Invalid cursor.' }],
    );
  }
}

/**
 * Turns `limit + 1` fetched rows into a page: drops the probe row and
 * derives `hasMore` / `nextCursor` from the last row returned.
 */
export function toPage<T>(
  rows: T[],
  limit: number,
  cursorOf: (row: T) => Cursor,
): { data: T[]; pagination: Pagination } {
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  const last = data.at(-1);
  return {
    data,
    pagination: {
      limit,
      hasMore,
      nextCursor: hasMore && last ? encodeCursor(cursorOf(last)) : null,
    },
  };
}
