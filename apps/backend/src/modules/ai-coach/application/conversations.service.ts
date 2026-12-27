import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../../common/exceptions/error-codes.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { MessageRole } from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';

export interface NewMessage {
  role: MessageRole;
  content: string;
  intent?: string | null;
  structuredData?: Prisma.InputJsonObject | null;
  model?: string | null;
  tokenUsage?: Prisma.InputJsonObject | null;
}

const notFound = () =>
  new AppException(
    ErrorCode.RESOURCE_NOT_FOUND,
    'We could not find that conversation.',
    HttpStatus.NOT_FOUND,
  );

/** Coach conversations, each visible only to its owner (Phase 8.5). */
@Injectable()
export class ConversationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Task 8.5.1. */
  create(userId: string, title: string | null) {
    return this.prisma.conversation.create({ data: { userId, title } });
  }

  /** Task 8.5.2: most recently active first. */
  list(userId: string, limit = 50) {
    return this.prisma.conversation.findMany({
      where: { userId },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
  }

  /** Task 8.5.5: the conversation if it is the user's, else 404. */
  async owned(userId: string, conversationId: string) {
    const found = await this.prisma.conversation.findFirst({
      where: { id: conversationId, userId },
    });
    if (!found) throw notFound();
    return found;
  }

  /** Task 8.5.3: the messages, oldest first. */
  async messages(userId: string, conversationId: string) {
    await this.owned(userId, conversationId);
    return this.prisma.aIMessage.findMany({
      where: { conversationId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  /** The last `count` user and assistant messages, oldest first. */
  async recent(conversationId: string, count: number) {
    const rows = await this.prisma.aIMessage.findMany({
      where: { conversationId, role: { in: ['USER', 'ASSISTANT'] } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: count,
    });
    return rows.reverse();
  }

  /** Task 8.5.4: stores a message and marks the conversation active. */
  async addMessage(conversationId: string, message: NewMessage) {
    const [created] = await this.prisma.$transaction([
      this.prisma.aIMessage.create({
        data: {
          conversationId,
          role: message.role,
          content: message.content,
          intent: message.intent ?? null,
          structuredData: message.structuredData ?? undefined,
          model: message.model ?? null,
          tokenUsage: message.tokenUsage ?? undefined,
        },
      }),
      this.prisma.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);
    return created;
  }

  /**
   * Task 8.5.6: deletes the conversation and its messages for good (the
   * privacy-friendly choice; nothing financial depends on them). Audit
   * records of tool runs stay.
   */
  async remove(userId: string, conversationId: string) {
    const { count } = await this.prisma.conversation.deleteMany({
      where: { id: conversationId, userId },
    });
    if (count === 0) throw notFound();
    return { conversationId, deleted: true as const };
  }
}
