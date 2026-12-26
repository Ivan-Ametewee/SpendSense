import type { ConfigService } from '@nestjs/config';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type CryptoKey,
  type JWK,
} from 'jose';
import {
  InvalidTokenError,
  SupabaseJwtVerifier,
} from './supabase-jwt.verifier.js';

const SUPABASE_URL = 'https://project.supabase.co';
const ISSUER = `${SUPABASE_URL}/auth/v1`;
const USER_ID = '8f6c2b1e-4a2d-4c3b-9e1f-2a7d5c6b8e90';

let signingKey: CryptoKey;
let otherKey: CryptoKey;
let jwk: JWK;

beforeAll(async () => {
  const pair = await generateKeyPair('ES256');
  signingKey = pair.privateKey;
  jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES256' };
  otherKey = (await generateKeyPair('ES256')).privateKey;
});

function config(values: Record<string, string | undefined> = {}) {
  const all: Record<string, string | undefined> = {
    SUPABASE_URL,
    ...values,
  };
  return {
    get: (k: string) => all[k],
    getOrThrow: (k: string) => {
      if (!all[k]) throw new Error(`missing ${k}`);
      return all[k];
    },
  } as unknown as ConfigService;
}

function verifier(values?: Record<string, string | undefined>) {
  return new SupabaseJwtVerifier(
    config(values),
    createLocalJWKSet({ keys: [jwk] }),
  );
}

function token(
  overrides: { iss?: string; aud?: string; exp?: string | number } = {},
  key: CryptoKey = signingKey,
) {
  return new SignJWT({ email: 'ama@example.com', role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
    .setSubject(USER_ID)
    .setIssuer(overrides.iss ?? ISSUER)
    .setAudience(overrides.aud ?? 'authenticated')
    .setIssuedAt()
    .setExpirationTime(overrides.exp ?? '1h')
    .sign(key);
}

describe('SupabaseJwtVerifier', () => {
  it('accepts a valid Supabase token and returns the identity', async () => {
    await expect(verifier().verify(await token())).resolves.toEqual({
      id: USER_ID,
      email: 'ama@example.com',
      role: 'authenticated',
    });
  });

  it('derives the issuer from SUPABASE_URL when JWT_ISSUER is unset', async () => {
    const v = verifier({ SUPABASE_URL: `${SUPABASE_URL}/` });
    await expect(v.verify(await token())).resolves.toMatchObject({
      id: USER_ID,
    });
  });

  it.each([
    [
      'an expired token',
      () => token({ exp: Math.floor(Date.now() / 1000) - 60 }),
    ],
    ['a wrong issuer', () => token({ iss: 'https://evil.example/auth/v1' })],
    ['a wrong audience', () => token({ aud: 'anon' })],
    ['a token signed with another key', () => token({}, otherKey)],
  ])('rejects %s', async (_label, make) => {
    await expect(verifier().verify(await make())).rejects.toBeInstanceOf(
      InvalidTokenError,
    );
  });

  it('rejects unsigned (alg "none") and malformed tokens', async () => {
    const header = Buffer.from('{"alg":"none"}').toString('base64url');
    const body = Buffer.from(
      JSON.stringify({ sub: USER_ID, iss: ISSUER, aud: 'authenticated' }),
    ).toString('base64url');
    await expect(
      verifier().verify(`${header}.${body}.`),
    ).rejects.toBeInstanceOf(InvalidTokenError);
    await expect(verifier().verify('not-a-jwt')).rejects.toBeInstanceOf(
      InvalidTokenError,
    );
  });

  it('rejects HS256 tokens signed with a shared secret', async () => {
    const hs = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(USER_ID)
      .setIssuer(ISSUER)
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('x'.repeat(32)));
    await expect(verifier().verify(hs)).rejects.toBeInstanceOf(
      InvalidTokenError,
    );
  });
});
