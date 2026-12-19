import { INestApplication, ValidationPipe } from '@nestjs/common';

export const DEFAULT_API_PREFIX = 'api/v1';

/** Applies global HTTP configuration shared by main.ts and e2e tests. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(process.env.API_PREFIX ?? DEFAULT_API_PREFIX);
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
}
