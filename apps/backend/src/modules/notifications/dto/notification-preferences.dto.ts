import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import {
  ALERT_FREQUENCIES,
  type AlertFrequency,
} from '../domain/notification-rules.js';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** PATCH /notifications/preferences (spec §21.6). */
export class UpdateNotificationPreferencesDto {
  @IsOptional() @IsBoolean() billsEnabled?: boolean;
  @IsOptional() @IsBoolean() shortfallEnabled?: boolean;
  @IsOptional() @IsBoolean() incomeEnabled?: boolean;
  @IsOptional() @IsBoolean() savingsEnabled?: boolean;
  @IsOptional() @IsBoolean() quietHoursEnabled?: boolean;

  @IsOptional()
  @Matches(HHMM, { message: 'quietHoursStart must be a time like 22:00.' })
  quietHoursStart?: string;

  @IsOptional()
  @Matches(HHMM, { message: 'quietHoursEnd must be a time like 07:00.' })
  quietHoursEnd?: string;

  /** Task 9.3.5: reminder lead time for bills. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(14)
  billReminderDays?: number;

  /** Task 9.3.5: how often ongoing problems are repeated. */
  @IsOptional()
  @IsIn(ALERT_FREQUENCIES, {
    message: 'alertFrequency must be DAILY or WEEKLY.',
  })
  alertFrequency?: AlertFrequency;
}
