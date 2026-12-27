import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { paginated } from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { UpdateNotificationPreferencesDto } from './dto/notification-preferences.dto.js';
import { NotificationQuery } from './dto/notification.query.js';
import { toNotificationView } from './notification.view.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** §21.1. */
  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Query() query: NotificationQuery,
  ) {
    const page = await this.notifications.list(userId, query);
    return paginated({
      data: page.data.map(toNotificationView),
      pagination: page.pagination,
    });
  }

  /** §21.5 (declared before :id so "preferences" is not read as an id). */
  @Get('preferences')
  async preferences(@CurrentUserId() userId: string) {
    return ok(await this.notifications.settings(userId));
  }

  /** §21.6. */
  @Patch('preferences')
  async updatePreferences(
    @CurrentUserId() userId: string,
    @Body() body: UpdateNotificationPreferencesDto,
  ) {
    return ok(await this.notifications.updateSettings(userId, body));
  }

  /** §21.2. */
  @Get(':notificationId')
  async get(
    @CurrentUserId() userId: string,
    @Param('notificationId', ParseIdPipe) notificationId: string,
  ) {
    return ok(
      toNotificationView(await this.notifications.get(userId, notificationId)),
    );
  }

  /** §21.3. */
  @Post(':notificationId/read')
  @HttpCode(200)
  async read(
    @CurrentUserId() userId: string,
    @Param('notificationId', ParseIdPipe) notificationId: string,
  ) {
    return ok(
      toNotificationView(
        await this.notifications.markRead(userId, notificationId),
      ),
    );
  }

  /** §21.4. */
  @Post(':notificationId/dismiss')
  @HttpCode(200)
  async dismiss(
    @CurrentUserId() userId: string,
    @Param('notificationId', ParseIdPipe) notificationId: string,
  ) {
    return ok(
      toNotificationView(
        await this.notifications.dismiss(userId, notificationId),
      ),
    );
  }
}
