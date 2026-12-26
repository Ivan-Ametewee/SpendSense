import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseJwtVerifier } from './supabase-jwt.verifier.js';

@Global()
@Module({
  providers: [
    {
      provide: SupabaseJwtVerifier,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new SupabaseJwtVerifier(config),
    },
  ],
  exports: [SupabaseJwtVerifier],
})
export class AuthModule {}
