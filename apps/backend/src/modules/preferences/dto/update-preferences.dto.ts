import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { IsIanaTimezone } from '../../../common/validation/is-iana-timezone.js';

export class UpdatePreferencesDto {
  /** ISO 4217 code; support is checked by the service (INVALID_CURRENCY). */
  @IsOptional()
  @Matches(/^[A-Z]{3}$/, { message: 'Enter a 3-letter currency code.' })
  defaultCurrency?: string;

  @IsOptional()
  @IsIanaTimezone()
  timezone?: string;

  /** Non-negative amount in minor units, as a string of digits. */
  @IsOptional()
  @Matches(/^\d{1,18}$/, {
    message: 'Safety buffer must be a non-negative whole amount.',
  })
  safetyBuffer?: string;

  /** 0 = Sunday ... 6 = Saturday. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  weekStartsOn?: number;
}
