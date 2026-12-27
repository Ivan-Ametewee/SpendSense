import { IsIn, IsOptional } from 'class-validator';
import { PaginationQuery } from '../../../common/http/pagination.js';

export const NOTIFICATION_STATUSES = [
  'PENDING',
  'SENT',
  'READ',
  'FAILED',
  'DISMISSED',
] as const;

/** GET /notifications (spec §21.1). */
export class NotificationQuery extends PaginationQuery {
  @IsOptional()
  @IsIn(NOTIFICATION_STATUSES, {
    message: `status must be one of ${NOTIFICATION_STATUSES.join(', ')}.`,
  })
  status?: (typeof NOTIFICATION_STATUSES)[number];
}
