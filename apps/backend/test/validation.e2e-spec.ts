import { Body, Controller, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsInt, IsString, Min } from 'class-validator';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { configureApp } from './../src/app.setup.js';

class SampleDto {
  @IsString()
  name!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}

@Controller('validation-sample')
class SampleController {
  @Post()
  create(@Body() body: SampleDto) {
    return {
      isDto: body instanceof SampleDto,
      name: body.name,
      quantity: body.quantity,
    };
  }
}

describe('Global validation (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SampleController],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const url = '/api/v1/validation-sample';

  it('accepts a valid payload and transforms it into the DTO', async () => {
    const res = await request(app.getHttpServer())
      .post(url)
      .send({ name: 'Rent', quantity: 2 })
      .expect(201);
    expect(res.body).toEqual({ isDto: true, name: 'Rent', quantity: 2 });
  });

  it('returns 400 for an invalid payload', () => {
    return request(app.getHttpServer())
      .post(url)
      .send({ name: 'Rent', quantity: 0 })
      .expect(400);
  });

  it('returns 400 for unknown properties', () => {
    return request(app.getHttpServer())
      .post(url)
      .send({ name: 'Rent', quantity: 2, userId: 'someone-else' })
      .expect(400);
  });
});

describe('Validation error format (e2e)', () => {
  it('reports field-level details with VALIDATION_ERROR', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SampleController],
    }).compile();
    const app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    const res = await request(app.getHttpServer())
      .post('/api/v1/validation-sample')
      .send({ name: 'Rent', quantity: 0 })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([
      { field: 'quantity', message: 'quantity must not be less than 1' },
    ]);
    await app.close();
  });
});
