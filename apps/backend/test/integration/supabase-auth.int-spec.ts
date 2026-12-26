import { ConfigService } from '@nestjs/config';
import { generateKeyPair, SignJWT } from 'jose';
import {
  InvalidTokenError,
  SupabaseJwtVerifier,
} from '../../src/modules/auth/supabase-jwt.verifier.js';

// Talks to the real Supabase project's JWKS endpoint (read-only).
describe('SupabaseJwtVerifier against the configured project', () => {
  const verifier = new SupabaseJwtVerifier(new ConfigService(process.env));

  it('loads the project signing keys and rejects a forged token', async () => {
    const { privateKey } = await generateKeyPair('ES256');
    const forged = await new SignJWT({ role: 'authenticated' })
      .setProtectedHeader({ alg: 'ES256', kid: 'not-a-project-key' })
      .setSubject(crypto.randomUUID())
      .setIssuer(`${process.env['SUPABASE_URL']}/auth/v1`)
      .setAudience('authenticated')
      .setExpirationTime('5m')
      .sign(privateKey);
    const error = await verifier.verify(forged).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InvalidTokenError);
    // JWKS was fetched and parsed; the key id simply isn't in it.
    expect((error as Error).message).toBe('ERR_JWKS_NO_MATCHING_KEY');
  });
});
