import { IsBoolean, IsOptional, Matches } from 'class-validator';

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
}
