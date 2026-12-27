import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp, DEFAULT_API_PREFIX } from './app.setup.js';
import { setupOpenApi } from './common/openapi/openapi.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Run onModuleDestroy hooks (e.g. Prisma disconnect) on SIGTERM/SIGINT.
  app.enableShutdownHooks();
  configureApp(app);
  setupOpenApi(app, process.env.API_PREFIX ?? DEFAULT_API_PREFIX);
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
