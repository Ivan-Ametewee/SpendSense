import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../../../common/exceptions/error-codes.js';
import type { FinancialTool } from './financial-tool.js';

export type ToolRun =
  | { status: 'OK'; tool: string; input: unknown; output: unknown }
  | { status: 'INVALID_INPUT'; tool: string; problems: string[] };

/**
 * The financial tool registry (Task 8.3.1): the only operations the coach
 * can trigger. Names outside it are refused; input is validated against
 * the tool's strict schema (Task 8.3.7); the user is the authenticated
 * caller passed in by the backend (Task 8.3.8).
 */
export class ToolRegistry {
  private readonly tools: ReadonlyMap<string, FinancialTool>;

  constructor(tools: readonly FinancialTool[]) {
    const map = new Map<string, FinancialTool>();
    for (const t of tools) {
      if (map.has(t.name)) throw new Error(`Duplicate tool ${t.name}`);
      map.set(t.name, t);
    }
    this.tools = map;
  }

  names(): string[] {
    return [...this.tools.keys()];
  }

  get(name: string): FinancialTool {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'The coach asked for an operation it is not allowed to run.',
        HttpStatus.FORBIDDEN,
      );
    }
    return tool;
  }

  /** Validates `args` and runs the tool for `userId`. */
  async run(userId: string, name: string, args: unknown): Promise<ToolRun> {
    const tool = this.get(name);
    const parsed = tool.input.safeParse(args ?? {});
    if (!parsed.success) {
      return {
        status: 'INVALID_INPUT',
        tool: name,
        problems: parsed.error.issues.map(
          (i) => `${i.path.join('.') || 'input'}: ${i.message}`,
        ),
      };
    }
    const output = await tool.execute(userId, parsed.data);
    return { status: 'OK', tool: name, input: parsed.data, output };
  }
}
