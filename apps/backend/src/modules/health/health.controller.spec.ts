import type { Response } from 'express';
import { HealthController } from './health.controller.js';
import type { HealthService, ReadinessResult } from './health.service.js';

function setup(result: ReadinessResult) {
  const health = {
    readiness: vi.fn().mockResolvedValue(result),
  } as unknown as HealthService;
  const status = vi.fn();
  const res = { status } as unknown as Response;
  return { controller: new HealthController(health), res, status };
}

describe('HealthController', () => {
  const healthy: ReadinessResult = {
    status: 'ok',
    checks: { database: 'up', redis: 'up' },
  };

  it('reports liveness with the service name', () => {
    expect(setup(healthy).controller.liveness()).toEqual({
      status: 'ok',
      service: 'spendsense-backend',
    });
  });

  it('returns readiness with the default 200 when healthy', async () => {
    const { controller, res, status } = setup(healthy);
    await expect(controller.readiness(res)).resolves.toEqual(healthy);
    expect(status).not.toHaveBeenCalled();
  });

  it('sets 503 when a dependency is down', async () => {
    const unhealthy: ReadinessResult = {
      status: 'error',
      checks: { database: 'down', redis: 'not_configured' },
    };
    const { controller, res, status } = setup(unhealthy);
    await expect(controller.readiness(res)).resolves.toEqual(unhealthy);
    expect(status).toHaveBeenCalledWith(503);
  });
});
