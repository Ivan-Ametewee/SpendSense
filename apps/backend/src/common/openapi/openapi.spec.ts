import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiExtension, ApiQuery } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { buildOpenApiDocument, PUBLIC_EXTENSION } from './openapi.js';

@Controller('cash-flow')
class FlowController {
  @Get('items')
  // The CLI plugin adds query params from DTOs in builds; declared here.
  @ApiQuery({ name: 'cursor', required: false })
  list(@Query('cursor') _cursor?: string) {
    return [];
  }

  @Get('items/:id')
  one(@Param('id') id: string) {
    return id;
  }

  @Post('items')
  create() {
    return {};
  }
}

@Controller('health')
@ApiExtension(PUBLIC_EXTENSION, true)
class OpenController {
  @Get()
  up() {
    return 'ok';
  }
}

async function document() {
  const ref = await Test.createTestingModule({
    controllers: [FlowController, OpenController],
  }).compile();
  const app = ref.createNestApplication();
  app.setGlobalPrefix('api/v1');
  await app.init();
  const doc = buildOpenApiDocument(app, 'api/v1');
  await app.close();
  return doc;
}

describe('buildOpenApiDocument (Tasks 15.1.2-15.1.8)', () => {
  it('tags routes by their first path segment', async () => {
    const doc = await document();
    expect(doc.paths['/api/v1/cash-flow/items'].get?.tags).toEqual([
      'Cash flow',
    ]);
    expect(doc.tags?.map((t) => t.name)).toEqual(['Cash flow', 'Health']);
  });

  it('requires the bearer token except on public routes', async () => {
    const doc = await document();
    expect(doc.components?.securitySchemes?.bearer).toMatchObject({
      scheme: 'bearer',
    });
    expect(doc.paths['/api/v1/cash-flow/items'].post?.security).toEqual([
      { bearer: [] },
    ]);
    const health = doc.paths['/api/v1/health'].get!;
    expect(health.security).toEqual([]);
    expect(health.responses['401']).toBeUndefined();
    expect(JSON.stringify(health)).not.toContain(PUBLIC_EXTENSION);
  });

  it('documents the envelopes, pagination and errors', async () => {
    const doc = await document();
    const schema = (op: { responses: Record<string, unknown> }, s: string) =>
      (
        op.responses[s] as {
          content: Record<string, { schema: { $ref: string } }>;
        }
      ).content['application/json'].schema.$ref;
    const items = doc.paths['/api/v1/cash-flow/items'];
    expect(schema(items.get!, '200')).toBe(
      '#/components/schemas/PaginatedResponse',
    );
    expect(schema(items.post!, '201')).toBe(
      '#/components/schemas/SuccessResponse',
    );
    expect(schema(items.post!, '400')).toBe(
      '#/components/schemas/ErrorResponse',
    );
    expect(items.post!.responses['404']).toBeUndefined();
    expect(
      doc.paths['/api/v1/cash-flow/items/{id}'].get!.responses['404'],
    ).toBeDefined();
    const error = doc.components!.schemas!.ErrorResponse as {
      properties: { error: { properties: { code: { enum: string[] } } } };
    };
    expect(error.properties.error.properties.code.enum).toContain(
      'VALIDATION_ERROR',
    );
  });

  it('lists its own route', async () => {
    const doc = await document();
    expect(doc.paths['/docs-json'].get?.summary).toBe('This OpenAPI document');
  });
});
