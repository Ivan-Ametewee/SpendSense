import { ValidateBy, type ValidationOptions } from 'class-validator';

export function isIanaTimezone(value: unknown): boolean {
  if (typeof value !== 'string' || value.length === 0) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Validates an IANA timezone name such as "Africa/Accra". */
export function IsIanaTimezone(options?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isIanaTimezone',
      validator: {
        validate: isIanaTimezone,
        defaultMessage: () => 'Enter a valid timezone, such as Africa/Accra.',
      },
    },
    options,
  );
}
