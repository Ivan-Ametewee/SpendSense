import { ApiExtension } from '@nestjs/swagger';
import { PUBLIC_EXTENSION } from '../../common/openapi/openapi.js';
import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import type { Response } from 'express';
import { HealthService, ReadinessResult } from './health.service.js';

export const SERVICE_NAME = 'spendsense-backend';

@Public()
@ApiExtension(PUBLIC_EXTENSION, true)
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** Liveness: confirms the process is running. No dependency checks. */
  @Get()
  liveness() {
    return { status: 'ok', service: SERVICE_NAME };
  }

  /** Readiness: 200 when required dependencies respond, otherwise 503. */
  @Get('ready')
  async readiness(
    @Res({ passthrough: true }) res: Response,
  ): Promise<ReadinessResult> {
    const result = await this.health.readiness();
    if (result.status !== 'ok') res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return result;
  }
}
