import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { defineTool } from './financial-tool.js';
import { ToolRegistry } from './tool-registry.js';

const execute = vi.fn((userId: string, input: { amount: number }) =>
  Promise.resolve({ userId, doubled: input.amount * 2 }),
);
const tool = defineTool({
  name: 'double',
  description: 'Doubles an amount',
  input: z.object({ amount: z.number().int().positive() }).strict(),
  execute,
});
const registry = new ToolRegistry([tool]);

describe('ToolRegistry (8.3.1, 8.3.7, 8.3.8)', () => {
  it('runs a registered tool for the given user with validated input', async () => {
    expect(await registry.run('user-1', 'double', { amount: 4 })).toEqual({
      status: 'OK',
      tool: 'double',
      input: { amount: 4 },
      output: { userId: 'user-1', doubled: 8 },
    });
  });

  it('refuses unregistered tools', async () => {
    await expect(
      registry.run('user-1', 'delete_account', {}),
    ).rejects.toMatchObject({ status: 403 });
    expect(registry.names()).toEqual(['double']);
  });

  it('validates input and never lets arguments pick the user', async () => {
    execute.mockClear();
    expect(
      await registry.run('user-1', 'double', { amount: -1 }),
    ).toMatchObject({ status: 'INVALID_INPUT' });
    expect(
      await registry.run('user-1', 'double', { amount: 1, userId: 'user-2' }),
    ).toMatchObject({
      status: 'INVALID_INPUT',
      problems: [expect.stringContaining('userId')],
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects duplicate names', () => {
    expect(() => new ToolRegistry([tool, tool])).toThrow(
      'Duplicate tool double',
    );
  });
});
