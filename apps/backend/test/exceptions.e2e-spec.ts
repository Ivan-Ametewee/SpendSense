import {
  Controller,
  Get,
  HttpStatus,
  INestApplication,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { configureApp } from './../src/app.setup.js';
import { AppException } from './../src/common/exceptions/app.exception.js';
import { ErrorCode } from './../src/common/exceptions/error-codes.js';

@Controller('errors')
class ErrorController {
  @Get('app')
  app() {
    throw new AppException(
      ErrorCode.INSUFFICIENT_BALANCE,
      'Account cannot support this operation.',
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }

  @Get('not-found')
  notFound() {
    throw new NotFoundException('Account not found.');
  }

  @Get('crash')
  crash() {
    throw new Error('db password=secret at line 42');
  }
}

describe('Global exception handling (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    Logger.overrideLogger(false);
    const moduleRef = await Test.createTestingModule({
      controllers: [ErrorController],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns AppException codes in the documented structure', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/errors/app')
      .expect(422);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'INSUFFICIENT_BALANCE',
        message: 'Account cannot support this operation.',
        details: [],
        requestId: expect.any(String),
      },
    });
  });

  it('maps standard HTTP exceptions to documented codes', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/errors/not-found')
      .expect(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('maps unknown routes to RESOURCE_NOT_FOUND', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/nope')
      .expect(404);
    expect(res.body.success).toBe(false);
  });

  it('hides internal error details and stack traces', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/errors/crash')
      .set('x-request-id', 'req-123')
      .expect(500);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
        details: [],
        requestId: 'req-123',
      },
    });
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });
});
