import { z } from 'zod';

/** How sure a figure is: what the UI and the model must keep apart. */
export type FactKind = 'RECORDED' | 'PROJECTED' | 'ESTIMATED' | 'HYPOTHETICAL';

/** One verified figure from a deterministic service. */
export interface Fact {
  id: string;
  label: string;
  /** Formatted for reading, e.g. "GHS 800.00" or "POSSIBLE_WITH_CAUTION". */
  value: string;
  kind: FactKind;
  /** Minor units when the fact is money, so answers can be checked. */
  amount?: bigint;
}

/**
 * The financial explanation input (Task 8.4.1): the question, what the
 * backend calculated, and nothing else. Facts are the only figures the
 * model may use.
 */
export interface ExplanationInput {
  question: string;
  intent: string;
  facts: readonly Fact[];
  /** Assumptions the calculations made, in plain words. */
  assumptions: readonly string[];
  /** Plain-language reasons from the engines, e.g. affordability. */
  notes: readonly string[];
}

/** The AI response schema (Task 8.4.3). */
export const explanationResponseSchema = z
  .object({
    answer: z.string().min(1).max(1500),
    citedFacts: z.array(z.string()).max(20).default([]),
    followUpQuestions: z.array(z.string().max(200)).max(3).default([]),
  })
  .strict();
export type ExplanationResponse = z.infer<typeof explanationResponseSchema>;

const MONEY =
  /(?:GH₵|GHS|GHC|₵)\s?(\d[\d,]*(?:\.\d{1,2})?)|(\d[\d,]*(?:\.\d{1,2})?)\s?(?:GHS|GHC|cedis?)\b/gi;

/** Money amounts written in a text, in minor units. */
export function amountsIn(text: string): bigint[] {
  const found: bigint[] = [];
  for (const m of text.matchAll(MONEY)) {
    const raw = (m[1] ?? m[2]).replace(/,/g, '');
    const [whole, fraction = ''] = raw.split('.');
    found.push(BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0')));
  }
  return found;
}

/**
 * Validates an explanation (Task 8.4.5): the schema, cited facts that
 * exist, and every money amount traceable to a fact or the question.
 * Returns the problems found (empty when it can be shown).
 */
export function explanationProblems(
  text: string,
  input: ExplanationInput,
):
  { ok: true; value: ExplanationResponse } | { ok: false; problems: string[] } {
  let json: unknown;
  try {
    json = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    return { ok: false, problems: ['The response was not valid JSON.'] };
  }
  const parsed = explanationResponseSchema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.map(
        (i) => `${i.path.join('.') || 'response'}: ${i.message}`,
      ),
    };
  }
  const problems: string[] = [];
  const ids = new Set(input.facts.map((f) => f.id));
  for (const id of parsed.data.citedFacts) {
    if (!ids.has(id))
      problems.push(`citedFacts: ${id} is not one of the facts.`);
  }
  // Task 8.4.6: figures not supplied are unsupported claims.
  const known = new Set(
    [
      ...input.facts.flatMap((f) =>
        f.amount === undefined ? [] : [f.amount < 0n ? -f.amount : f.amount],
      ),
      ...amountsIn(input.question),
      ...[...input.notes, ...input.assumptions].flatMap(amountsIn),
    ].map(String),
  );
  for (const amount of amountsIn(parsed.data.answer)) {
    if (!known.has(String(amount))) {
      problems.push(
        `answer mentions an amount (${amount} minor units) that is not in the facts.`,
      );
    }
  }
  return problems.length > 0
    ? { ok: false, problems }
    : { ok: true, value: parsed.data };
}

const KIND_WORDS: Record<FactKind, string> = {
  RECORDED: 'recorded',
  PROJECTED: 'projected',
  ESTIMATED: 'estimated',
  HYPOTHETICAL: 'what-if',
};

/**
 * The fallback when the model cannot give a supported answer (Task
 * 8.4.6): the verified facts and notes, labelled, and nothing invented.
 */
export function factualAnswer(input: ExplanationInput): ExplanationResponse {
  const lines = [
    "Here is what your records show. I couldn't put it into a fuller explanation just now.",
    ...input.notes,
    ...input.facts.map((f) => `${f.label}: ${f.value} (${KIND_WORDS[f.kind]})`),
  ];
  return {
    answer: lines.join('\n'),
    citedFacts: input.facts.map((f) => f.id),
    followUpQuestions: [],
  };
}
