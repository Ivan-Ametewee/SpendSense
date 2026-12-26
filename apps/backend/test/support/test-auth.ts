import { ConfigService } from '@nestjs/config';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type CryptoKey,
} from 'jose';
import { SupabaseJwtVerifier } from '../../src/modules/auth/supabase-jwt.verifier.js';

/**
 * Stand-in for Supabase Auth in tests: an ES256 key pair, a verifier that
 * trusts it, and a signer producing Supabase-shaped access tokens.
 */
export async function createTestAuth() {
  const { privateKey, publicKey } = await generateKeyPair('ES256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'ES256' };
  // Same derivation as SupabaseJwtVerifier.
  const issuer =
    process.env['JWT_ISSUER'] ||
    `${process.env['SUPABASE_URL']?.replace(/\/$/, '')}/auth/v1`;
  const verifier = new SupabaseJwtVerifier(
    new ConfigService(process.env),
    createLocalJWKSet({ keys: [jwk] }),
  );

  function sign(
    sub: string,
    opts: { email?: string; expiresIn?: string | number; key?: CryptoKey } = {},
  ) {
    return new SignJWT({
      email: opts.email ?? `${sub}@example.com`,
      role: 'authenticated',
    })
      .setProtectedHeader({ alg: 'ES256', kid: 'test' })
      .setSubject(sub)
      .setIssuer(issuer)
      .setAudience('authenticated')
      .setIssuedAt()
      .setExpirationTime(opts.expiresIn ?? '1h')
      .sign(opts.key ?? privateKey);
  }

  return { verifier, sign };
}
