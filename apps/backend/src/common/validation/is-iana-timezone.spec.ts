import { isIanaTimezone } from './is-iana-timezone.js';

describe('isIanaTimezone', () => {
  it.each(['Africa/Accra', 'Europe/London', 'UTC'])('accepts %s', (tz) =>
    expect(isIanaTimezone(tz)).toBe(true),
  );
  it.each(['Mars/Olympus', '', 'GMT+25', 42])('rejects %j', (tz) =>
    expect(isIanaTimezone(tz)).toBe(false),
  );
});
