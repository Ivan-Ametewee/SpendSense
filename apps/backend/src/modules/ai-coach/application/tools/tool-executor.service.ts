import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception.js';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { ToolRegistry, type ToolRun } from './tool-registry.js';

export type ToolOutcome =
  | ToolRun
  | { status: 'REFUSED'; tool: string }
  | { status: 'ERROR'; tool: string; code: string; message: string };

/**
 * Runs coach tool requests for the authenticated user and records every
 * attempt in the audit log (Task 8.3.9): the tool, the validated input
 * (or why it was refused), the outcome and timing. Business errors (an
 * invalid purchase date, say) are returned, not thrown, so the coach can
 * explain them.
 */
@Injectable()
export class ToolExecutorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ToolRegistry,
  ) {}

  async execute(
    userId: string,
    tool: string,
    args: unknown,
    context: { conversationId?: string } = {},
  ): Promise<ToolOutcome> {
    const started = Date.now();
    let outcome: ToolOutcome;
    try {
      outcome = await this.registry.run(userId, tool, args);
    } catch (error) {
      if (!(error instanceof AppException)) throw error;
      outcome =
        error.getStatus() === 403 && !this.registry.names().includes(tool)
          ? { status: 'REFUSED', tool }
          : { status: 'ERROR', tool, code: error.code, message: error.message };
    }
    const created =
      outcome.status === 'OK'
        ? (this.registry.get(tool).createdId?.(outcome.output) ?? null)
        : null;
    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'AI_TOOL_CALL',
        entityType: 'ai_tool_call',
        entityId: created ?? randomUUID(),
        newValues: {
          tool,
          input:
            outcome.status === 'OK'
              ? (outcome.input as Prisma.InputJsonValue)
              : null,
          problems:
            outcome.status === 'INVALID_INPUT' ? outcome.problems : null,
        },
        metadata: {
          status: outcome.status,
          errorCode: outcome.status === 'ERROR' ? outcome.code : null,
          createdRecordId: created,
          conversationId: context.conversationId ?? null,
          durationMs: Date.now() - started,
        },
      },
    });
    return outcome;
  }
}
