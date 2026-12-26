import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseAuthProvider } from './supabase-auth.provider.js';
import { SupabaseJwtVerifier } from './supabase-jwt.verifier.js';

@Global()
@Module({
  providers: [
    {
      provide: SupabaseJwtVerifier,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new SupabaseJwtVerifier(config),
    },
    SupabaseAuthProvider,
  ],
  exports: [SupabaseJwtVerifier],
})
export class AuthModule {}
