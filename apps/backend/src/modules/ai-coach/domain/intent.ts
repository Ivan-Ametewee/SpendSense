import { z } from 'zod';

/**
 * Supported financial question intents (Task 8.2.1). Anything else is
 * UNSUPPORTED and gets a fixed, helpful reply.
 */
export const FINANCIAL_INTENTS = [
  'FINANCIAL_SUMMARY',
  'SPENDING_EXPLANATION',
  'CASH_FLOW_FORECAST',
  'AFFORDABILITY_CHECK',
  'SCENARIO_SIMULATION',
  'SAVINGS_PLANNING',
  'COMMITMENT_PRIORITIZATION',
] as const;
export type FinancialIntent = (typeof FINANCIAL_INTENTS)[number];
export type Intent = FinancialIntent | 'UNSUPPORTED';

export const INTENT_DESCRIPTIONS: Record<Intent, string> = {
  FINANCIAL_SUMMARY: 'Where the user stands: balances, income, spending.',
  SPENDING_EXPLANATION: 'Where money went, by category or period.',
  CASH_FLOW_FORECAST: 'Projected balances and possible shortfalls ahead.',
  AFFORDABILITY_CHECK: 'Whether a specific purchase is affordable.',
  SCENARIO_SIMULATION:
    'What would happen if something changed (extra expense or income, delayed income).',
  SAVINGS_PLANNING: 'How much could be saved, or progress towards goals.',
  COMMITMENT_PRIORITIZATION: 'Which bills or debts to pay first.',
  UNSUPPORTED: 'Anything else, including non-financial questions.',
};

/** An amount the model read from the question, in major units ("800.50"). */
const majorAmount = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).replace(/,/g, '').trim())
  .pipe(
    z
      .string()
      .regex(/^\d{1,13}(\.\d{1,2})?$/, 'amount must have at most 2 decimals'),
  );

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'dates must be YYYY-MM-DD');

/**
 * The intent classification schema (Task 8.2.2). The model only reads the
 * question; every field is checked here before anything uses it.
 */
export const intentClassificationSchema = z
  .object({
    // Task 8.2.5: any intent outside the list is treated as UNSUPPORTED.
    intent: z
      .string()
      .transform((i): Intent =>
        (FINANCIAL_INTENTS as readonly string[]).includes(i)
          ? (i as FinancialIntent)
          : 'UNSUPPORTED',
      ),
    entities: z
      .object({
        amount: majorAmount.nullish(),
        currency: z
          .string()
          .regex(/^[A-Za-z]{3}$/)
          .transform((c) => c.toUpperCase())
          .nullish(),
        date: isoDate.nullish(),
        description: z.string().max(200).nullish(),
        period: z.enum(['WEEK', 'MONTH', 'QUARTER', 'YEAR']).nullish(),
        horizonDays: z
          .union([
            z.literal(7),
            z.literal(14),
            z.literal(30),
            z.literal(60),
            z.literal(90),
          ])
          .nullish(),
        delayDays: z.number().int().min(1).max(90).nullish(),
        scenarioType: z
          .enum(['ONE_TIME_EXPENSE', 'ONE_TIME_INCOME', 'INCOME_DELAY'])
          .nullish(),
      })
      .strict()
      .default({}),
    missingInformation: z.array(z.string().max(200)).max(5).default([]),
  })
  .strict();

export type IntentClassification = z.infer<typeof intentClassificationSchema>;

/** Minor units from a validated major-unit amount ("800.5" → 80050n). */
export function toMinorUnits(major: string): bigint {
  const [whole, fraction = ''] = major.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

/**
 * Validates model output (Task 8.2.4): JSON text in, a checked
 * classification or the problems found out. Never throws.
 */
export function parseIntentClassification(
  text: string,
):
  | { ok: true; value: IntentClassification }
  | { ok: false; problems: string[] } {
  let json: unknown;
  try {
    json = JSON.parse(stripFences(text));
  } catch {
    return { ok: false, problems: ['The response was not valid JSON.'] };
  }
  const result = intentClassificationSchema.safeParse(json);
  if (!result.success) {
    return {
      ok: false,
      problems: result.error.issues.map(
        (i) => `${i.path.join('.') || 'response'}: ${i.message}`,
      ),
    };
  }
  return { ok: true, value: result.data };
}

/** Some models wrap JSON in ``` fences despite instructions. */
function stripFences(text: string) {
  const t = text.trim();
  const m = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(t);
  return m ? m[1] : t;
}

/**
 * The reply to an unsupported question (Task 8.2.5): fixed text, so the
 * model never improvises outside what the app can verify.
 */
export const UNSUPPORTED_REPLY =
  "I can only help with your money in SpendSense. Try asking where you stand, where your money went, what's coming up, whether you can afford something, what would happen if something changed, how much you could save, or which bills to pay first.";
