import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  type OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';
import { ErrorCode } from '../exceptions/error-codes.js';

/** Where the docs are served (outside the API prefix). */
export const DOCS_PATH = 'docs';

/** Marks a controller whose routes need no token (Task 15.1.4). */
export const PUBLIC_EXTENSION = 'x-public';

const BEARER = 'bearer';
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

/** The envelopes every route answers with (api-specification.md §3). */
const SCHEMAS = {
  SuccessResponse: {
    type: 'object',
    required: ['success', 'data'],
    properties: {
      success: { type: 'boolean', enum: [true] },
      data: {
        description:
          'The result; its shape per route is in api-specification.md. Money is a string of integer minor units.',
      },
    },
  },
  Pagination: {
    type: 'object',
    required: ['limit', 'hasMore', 'nextCursor'],
    properties: {
      limit: { type: 'integer' },
      hasMore: { type: 'boolean' },
      nextCursor: {
        type: 'string',
        nullable: true,
        description: 'Pass as `cursor` for the next page.',
      },
    },
  },
  PaginatedResponse: {
    type: 'object',
    required: ['success', 'data', 'pagination'],
    properties: {
      success: { type: 'boolean', enum: [true] },
      data: { type: 'array', items: {} },
      pagination: ref('Pagination'),
    },
  },
  ErrorDetail: {
    type: 'object',
    required: ['message'],
    properties: {
      field: { type: 'string' },
      message: { type: 'string' },
    },
  },
  ErrorResponse: {
    type: 'object',
    required: ['success', 'error'],
    properties: {
      success: { type: 'boolean', enum: [false] },
      error: {
        type: 'object',
        required: ['code', 'message', 'details', 'requestId'],
        properties: {
          code: { type: 'string', enum: Object.values(ErrorCode) },
          message: { type: 'string' },
          details: { type: 'array', items: ref('ErrorDetail') },
          requestId: { type: 'string' },
        },
      },
    },
  },
};

const ERRORS: Record<string, string> = {
  '400': 'Invalid input (VALIDATION_ERROR, with field details).',
  '401': 'Missing, invalid or expired token.',
  '404': 'Not found, or not yours.',
  '429': 'Too many requests.',
  '500': 'Unexpected error; no internals are returned.',
};

type Operation = {
  tags?: string[];
  security?: Record<string, string[]>[];
  parameters?: { name?: string; in?: string }[];
  responses: Record<string, { description?: string; content?: unknown }>;
  [PUBLIC_EXTENSION]?: boolean;
};

/**
 * Tasks 15.1.2-15.1.8: builds the OpenAPI document. Request DTOs come
 * from the swagger CLI plugin (nest-cli.json); tags, auth, envelopes,
 * errors and pagination are added here for every route alike, so new
 * routes are documented without extra decorators.
 */
export function buildOpenApiDocument(
  app: INestApplication,
  prefix: string,
): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('SpendSense API')
    .setVersion('1.0')
    .setDescription(
      'Deterministic finance API for SpendSense. Responses use the `success` envelope; ' +
        'money is a string of integer minor units. Writes that create financial records ' +
        'accept an `Idempotency-Key` header. Full contract: api-specification.md.',
    )
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'Supabase JWT' },
      BEARER,
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  document.components = {
    ...document.components,
    schemas: { ...document.components?.schemas, ...SCHEMAS },
  };
  const tags = new Set<string>();
  for (const [path, item] of Object.entries(document.paths)) {
    const tag = tagFor(path, prefix);
    tags.add(tag);
    for (const op of Object.values(item) as Operation[]) {
      if (!op?.responses) continue;
      describe(op, path, tag);
    }
  }
  document.tags = [...tags].sort().map((name) => ({ name }));
  document.paths[`/${DOCS_PATH}-json`] = {
    get: {
      tags: ['Docs'],
      summary: 'This OpenAPI document',
      security: [],
      responses: { '200': { description: 'The document' } },
    },
  };
  return document;
}

function describe(op: Operation, path: string, tag: string) {
  const isPublic = op[PUBLIC_EXTENSION] === true;
  delete op[PUBLIC_EXTENSION];
  op.tags = [tag];
  op.security = isPublic ? [] : [{ [BEARER]: [] }];
  const paged = (op.parameters ?? []).some(
    (p) => p.in === 'query' && p.name === 'cursor',
  );
  for (const [status, response] of Object.entries(op.responses)) {
    if (status.startsWith('2')) {
      response.content = {
        'application/json': {
          schema: ref(paged ? 'PaginatedResponse' : 'SuccessResponse'),
        },
      };
    }
  }
  const errors = ['400', '500', '429'];
  if (!isPublic) errors.push('401');
  if (path.includes('{')) errors.push('404');
  for (const status of errors) {
    op.responses[status] ??= {
      description: ERRORS[status],
      content: { 'application/json': { schema: ref('ErrorResponse') } },
    };
  }
}

/** "/api/v1/cash-flow/forecast" → "Cash flow". */
function tagFor(path: string, prefix: string): string {
  const rest = path.replace(new RegExp(`^/${prefix}/?`), '');
  const segment = rest.split('/')[0] || 'root';
  const words = segment.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Serves the docs at /docs (JSON at /docs-json) unless turned off. */
export function setupOpenApi(app: INestApplication, prefix: string): void {
  if (process.env.API_DOCS === 'false') return;
  SwaggerModule.setup(DOCS_PATH, app, () => buildOpenApiDocument(app, prefix));
}
