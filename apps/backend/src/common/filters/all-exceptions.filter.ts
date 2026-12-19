import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { AppException, ErrorDetail } from '../exceptions/app.exception.js';
import { ErrorCode } from '../exceptions/error-codes.js';

const STATUS_CODES: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.VALIDATION_ERROR,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCode.RESOURCE_NOT_FOUND,
  [HttpStatus.CONFLICT]: ErrorCode.DUPLICATE_OPERATION,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.RATE_LIMIT_EXCEEDED,
};

const INTERNAL_MESSAGE = 'An unexpected error occurred.';

/** Converts every error into the documented API error structure. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();
    const requestId = request.header('x-request-id') ?? randomUUID();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    if (status >= 500) {
      this.logger.error(
        `requestId=${requestId} ${request.method} ${request.path}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      success: false,
      error: { ...describe(exception, status), requestId },
    });
  }
}

function describe(
  exception: unknown,
  status: number,
): { code: ErrorCode; message: string; details: ErrorDetail[] } {
  if (exception instanceof AppException) {
    return {
      code: exception.code,
      message: exception.message,
      details: exception.details,
    };
  }
  if (exception instanceof HttpException && status < 500) {
    return {
      code: STATUS_CODES[status] ?? ErrorCode.VALIDATION_ERROR,
      message: exception.message,
      details: [],
    };
  }
  // Never expose internal error messages or stack traces to clients.
  return {
    code: ErrorCode.INTERNAL_SERVER_ERROR,
    message: INTERNAL_MESSAGE,
    details: [],
  };
}
