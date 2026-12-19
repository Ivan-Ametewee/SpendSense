import {
  HttpStatus,
  INestApplication,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import {
  AppException,
  ErrorDetail,
} from './common/exceptions/app.exception.js';
import { ErrorCode } from './common/exceptions/error-codes.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';

export const DEFAULT_API_PREFIX = 'api/v1';

/** Applies global HTTP configuration shared by main.ts and e2e tests. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(process.env.API_PREFIX ?? DEFAULT_API_PREFIX);
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      exceptionFactory: (errors) =>
        new AppException(
          ErrorCode.VALIDATION_ERROR,
          'The supplied information is invalid.',
          HttpStatus.BAD_REQUEST,
          flattenValidationErrors(errors),
        ),
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
}

export function flattenValidationErrors(
  errors: ValidationError[],
  parent?: string,
): ErrorDetail[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.values(error.constraints ?? {}).map((message) => ({
      field,
      message,
    }));
    return [...own, ...flattenValidationErrors(error.children ?? [], field)];
  });
}
