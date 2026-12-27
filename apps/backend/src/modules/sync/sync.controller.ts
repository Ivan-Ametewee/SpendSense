import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { PushSyncDto } from './dto/push-sync.dto.js';
import { SyncService } from './sync.service.js';

@Controller('sync')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  /**
   * Task 14.3.4: uploads queued offline changes. Always 200: every
   * operation's own outcome is in `results` (spec §22.1).
   */
  @Post('push')
  @HttpCode(200)
  async push(@CurrentUserId() userId: string, @Body() body: PushSyncDto) {
    return ok(await this.sync.push(userId, body));
  }
}
