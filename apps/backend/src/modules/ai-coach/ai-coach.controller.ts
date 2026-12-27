import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { ChatOrchestratorService } from './application/chat-orchestrator.service.js';
import { ConversationsService } from './application/conversations.service.js';
import {
  toChatView,
  toConversationView,
  toMessageView,
} from './ai-coach.view.js';
import { ChatDto, CreateConversationDto } from './dto/chat.dto.js';

@Controller('ai-coach')
export class AiCoachController {
  constructor(
    private readonly orchestrator: ChatOrchestratorService,
    private readonly conversations: ConversationsService,
  ) {}

  /** Ask the coach (§20.1). */
  @Post('chat')
  @HttpCode(200)
  async chat(@CurrentUserId() userId: string, @Body() body: ChatDto) {
    const { conversation, reply } = await this.orchestrator.chat(userId, body);
    return ok(toChatView(conversation.id, reply));
  }

  @Post('conversations')
  async create(
    @CurrentUserId() userId: string,
    @Body() body: CreateConversationDto,
  ) {
    return ok(
      toConversationView(
        await this.conversations.create(userId, body.title ?? null),
      ),
    );
  }

  /** §20.4. */
  @Get('conversations')
  async list(@CurrentUserId() userId: string) {
    return ok((await this.conversations.list(userId)).map(toConversationView));
  }

  /** §20.5. */
  @Get('conversations/:conversationId/messages')
  async messages(
    @CurrentUserId() userId: string,
    @Param('conversationId', ParseIdPipe) conversationId: string,
  ) {
    return ok(
      (await this.conversations.messages(userId, conversationId)).map(
        toMessageView,
      ),
    );
  }

  /** §20.6. */
  @Delete('conversations/:conversationId')
  async remove(
    @CurrentUserId() userId: string,
    @Param('conversationId', ParseIdPipe) conversationId: string,
  ) {
    return ok(await this.conversations.remove(userId, conversationId));
  }
}
