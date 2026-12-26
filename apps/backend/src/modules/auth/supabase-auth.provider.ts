import { Injectable, type ExecutionContext } from '@nestjs/common';
import {
  AuthenticationError,
  AuthenticationProvider,
  AuthenticationRegistry,
} from '@nestjs/authentication';
import {
  InvalidTokenError,
  SupabaseJwtVerifier,
  type SupabaseIdentity,
} from './supabase-jwt.verifier.js';

/**
 * Authenticates `Authorization: Bearer <Supabase access token>` requests.
 * The authenticated user is the token's identity; the application `users`
 * row may not exist yet (it is created on first profile setup), so services
 * load it when they need it.
 */
@Injectable()
export class SupabaseAuthProvider extends AuthenticationProvider<SupabaseIdentity> {
  constructor(
    private readonly verifier: SupabaseJwtVerifier,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async authenticate(context: ExecutionContext) {
    const header = this.header(context, 'authorization');
    if (!header?.startsWith('Bearer ')) return null; // no credentials → 401
    try {
      return { user: await this.verifier.verify(header.slice(7).trim()) };
    } catch (error) {
      if (error instanceof InvalidTokenError) {
        throw new AuthenticationError(
          'Your session is invalid or has expired.',
        );
      }
      throw error;
    }
  }

  challenge() {
    return 'Bearer';
  }
}
