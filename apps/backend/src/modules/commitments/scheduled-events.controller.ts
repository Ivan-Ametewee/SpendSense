import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { paginated } from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { ListScheduledEventsQuery } from './dto/list-scheduled-events.query.js';
import { PayScheduledEventDto } from './dto/pay-scheduled-event.dto.js';
import { ScheduledEventsService } from './scheduled-events.service.js';

@Controller('scheduled-events')
export class ScheduledEventsController {
  constructor(private readonly events: ScheduledEventsService) {}

  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Query() query: ListScheduledEventsQuery,
  ) {
    return paginated(await this.events.list(userId, query));
  }

  @Get(':eventId')
  async get(
    @CurrentUserId() userId: string,
    @Param('eventId', ParseIdPipe) eventId: string,
  ) {
    return ok(await this.events.get(userId, eventId));
  }

  /** Records the actual expense; send Idempotency-Key for safe retries. */
  @Post(':eventId/pay')
  async pay(
    @CurrentUserId() userId: string,
    @Param('eventId', ParseIdPipe) eventId: string,
    @Body() body: PayScheduledEventDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return ok(await this.events.pay(userId, eventId, body, idempotencyKey));
  }
}
