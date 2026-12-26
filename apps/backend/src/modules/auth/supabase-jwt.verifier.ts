import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createRemoteJWKSet,
  errors,
  jwtVerify,
  type JWTVerifyGetKey,
} from 'jose';

/** The identity carried by a verified Supabase access token. */
export interface SupabaseIdentity {
  /** Supabase Auth user UUID (`sub`). Equals `users.id`. */
  id: string;
  email: string | null;
  /** Supabase role claim, e.g. "authenticated". */
  role: string | null;
}

export class InvalidTokenError extends Error {}

/** Asymmetric algorithms Supabase signs access tokens with. */
const ALLOWED_ALGORITHMS = ['ES256', 'RS256'];

/**
 * Verifies Supabase-issued access tokens against the project's published
 * signing keys (JWKS), issuer and audience. Keys are fetched lazily and
 * cached by `jose`; unknown key ids trigger a refetch (key rotation).
 */
@Injectable()
export class SupabaseJwtVerifier {
  private readonly issuer: string;
  private readonly audience: string;
  private readonly keys: JWTVerifyGetKey;

  constructor(config: ConfigService, keys?: JWTVerifyGetKey) {
    const supabaseUrl = config
      .getOrThrow<string>('SUPABASE_URL')
      .replace(/\/$/, '');
    this.issuer = config.get<string>('JWT_ISSUER') || `${supabaseUrl}/auth/v1`;
    this.audience = config.get<string>('JWT_AUDIENCE') || 'authenticated';
    this.keys =
      keys ??
      createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`));
  }

  /** Returns the token's identity, or throws InvalidTokenError. */
  async verify(token: string): Promise<SupabaseIdentity> {
    try {
      const { payload } = await jwtVerify(token, this.keys, {
        issuer: this.issuer,
        audience: this.audience,
        algorithms: ALLOWED_ALGORITHMS,
        requiredClaims: ['sub', 'exp'],
      });
      return {
        id: payload.sub!,
        email: typeof payload['email'] === 'string' ? payload['email'] : null,
        role: typeof payload['role'] === 'string' ? payload['role'] : null,
      };
    } catch (error) {
      if (error instanceof errors.JOSEError) {
        throw new InvalidTokenError(error.code);
      }
      throw error;
    }
  }
}
