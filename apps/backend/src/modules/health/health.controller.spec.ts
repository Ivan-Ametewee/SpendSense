import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('reports liveness with the service name', () => {
    expect(new HealthController().liveness()).toEqual({
      status: 'ok',
      service: 'spendsense-backend',
    });
  });
});
