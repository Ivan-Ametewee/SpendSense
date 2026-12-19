import { Controller, Get } from '@nestjs/common';

export const SERVICE_NAME = 'spendsense-backend';

@Controller('health')
export class HealthController {
  /** Liveness: confirms the process is running. No dependency checks. */
  @Get()
  liveness() {
    return { status: 'ok', service: SERVICE_NAME };
  }
}
