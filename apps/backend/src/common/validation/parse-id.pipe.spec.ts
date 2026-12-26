import { AppException } from '../exceptions/app.exception.js';
import { ParseIdPipe } from './parse-id.pipe.js';

describe('ParseIdPipe', () => {
  const pipe = new ParseIdPipe();

  it('passes a UUID through', () => {
    const id = crypto.randomUUID();
    expect(pipe.transform(id)).toBe(id);
  });

  it.each(['1', 'abc', "1' OR '1'='1", ''])('answers 404 for %j', (value) => {
    expect(() => pipe.transform(value)).toThrow(AppException);
    try {
      pipe.transform(value);
    } catch (e) {
      expect((e as AppException).getStatus()).toBe(404);
    }
  });
});
