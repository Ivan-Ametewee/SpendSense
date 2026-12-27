import { Module } from '@nestjs/common';
import { ForecastingModule } from '../forecasting/forecasting.module.js';
import { OverviewModule } from '../overview/overview.module.js';
import { AlertsService } from './alerts.service.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';

/** In-app notifications and preferences (Phase 9, spec §21). */
@Module({
  imports: [ForecastingModule, OverviewModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, AlertsService],
  exports: [NotificationsService, AlertsService],
})
export class NotificationsModule {}
