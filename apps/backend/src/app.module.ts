import { Module } from '@nestjs/common';
import { ConditionalModule, ConfigModule } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { validateEnv } from './config/env.validation.js';
import { OwnershipModule } from './common/ownership/ownership.module.js';
import { PrismaModule } from './infrastructure/database/prisma.module.js';
import { IdempotencyModule } from './infrastructure/idempotency/idempotency.module.js';
import { AccountingModule } from './modules/accounting/accounting.module.js';
import { AccountsModule } from './modules/accounts/accounts.module.js';
import { TransactionsModule } from './modules/transactions/transactions.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { IncomeModule } from './modules/income/income.module.js';
import { CommitmentsModule } from './modules/commitments/commitments.module.js';
import { SavingsModule } from './modules/savings/savings.module.js';
import { DebtsModule } from './modules/debts/debts.module.js';
import { OverviewModule } from './modules/overview/overview.module.js';
import { ForecastingModule } from './modules/forecasting/forecasting.module.js';
import { ScenariosModule } from './modules/scenarios/scenarios.module.js';
import { AffordabilityModule } from './modules/affordability/affordability.module.js';
import { ResilienceModule } from './modules/resilience/resilience.module.js';
import { AiCoachModule } from './modules/ai-coach/ai-coach.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { PreferencesModule } from './modules/preferences/preferences.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { SyncModule } from './modules/sync/sync.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { backgroundJobsEnabled } from './infrastructure/queue/queue.constants.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Environment-specific file first (.env.development, .env.test,
      // .env.production), then the shared .env. Real env vars win over both.
      envFilePath: [`.env.${process.env.NODE_ENV ?? 'development'}`, '.env'],
      validate: validateEnv,
    }),
    PrismaModule,
    IdempotencyModule,
    OwnershipModule,
    // Global guard: every route requires a valid Supabase token unless
    // marked @Public().
    AuthenticationModule.forRoot({}),
    AuthModule,
    HealthModule,
    UsersModule,
    PreferencesModule,
    AccountingModule,
    AccountsModule,
    TransactionsModule,
    CategoriesModule,
    IncomeModule,
    CommitmentsModule,
    SavingsModule,
    DebtsModule,
    OverviewModule,
    ForecastingModule,
    ScenariosModule,
    AffordabilityModule,
    ResilienceModule,
    AiCoachModule,
    NotificationsModule,
    SyncModule,
    // Workers and schedules: production by default (see backgroundJobsEnabled).
    ConditionalModule.registerWhen(JobsModule, backgroundJobsEnabled),
  ],
})
export class AppModule {}
