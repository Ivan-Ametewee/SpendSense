import type { z } from 'zod';

/**
 * A backend operation the coach may run (architecture §14.4). Tools are
 * ordinary services behind a strict input schema; the user is always the
 * authenticated caller, never an argument.
 */
export interface FinancialTool<S extends z.ZodType = z.ZodType, O = unknown> {
  name: string;
  description: string;
  /** Strict: unknown fields (a userId, say) are rejected. */
  input: S;
  /** Runs for the authenticated user with validated input. */
  execute(userId: string, input: z.output<S>): Promise<O>;
  /** Id of a record the run created, for the audit trail. */
  createdId?(output: O): string | null;
}

/** Defines a tool with its input type inferred from the schema. */
export const defineTool = <S extends z.ZodType, O>(
  tool: FinancialTool<S, O>,
): FinancialTool<S, O> => tool;
