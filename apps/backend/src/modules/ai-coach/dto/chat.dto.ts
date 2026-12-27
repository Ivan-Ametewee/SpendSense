import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

/** POST /ai-coach/chat (spec §20.1). */
export class ChatDto {
  /** Continue a conversation; omit or null to start one. */
  @IsOptional()
  @IsUUID('all', { message: 'conversationId must be an id.' })
  conversationId?: string | null;

  @IsString()
  @MinLength(1, { message: 'Type a question.' })
  @MaxLength(1000, { message: 'Keep the question under 1000 characters.' })
  message!: string;
}

/** POST /ai-coach/conversations. */
export class CreateConversationDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  title?: string;
}
