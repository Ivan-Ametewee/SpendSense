import { Injectable } from '@nestjs/common';
import { formatDateOnly } from '../../../common/validation/date-only.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { today } from '../../commitments/occurrence-generator.service.js';
import type { AIChatMessage, AIResponseMetadata } from '../domain/ai-model.js';
import { planFor } from '../domain/intent-plan.js';
import { buildExplanationContext } from './context-builder.js';
import { ConversationsService } from './conversations.service.js';
import { ExplanationService } from './explanation.service.js';
import { IntentClassifierService } from './intent-classifier.service.js';
import {
  ToolExecutorService,
  type ToolOutcome,
} from './tools/tool-executor.service.js';

/** Earlier turns the classifier sees, to resolve follow-ups. */
const HISTORY_MESSAGES = 6;

type Json = Record<string, unknown>;

/**
 * The chat orchestrator (Task 8.5.7, spec §20.7): classify, validate,
 * run the fixed tools for that intent, explain the verified results,
 * validate the explanation, store both messages. The financial result
 * comes from the engines, never from the model's text.
 */
@Injectable()
export class ChatOrchestratorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversations: ConversationsService,
    private readonly classifier: IntentClassifierService,
    private readonly tools: ToolExecutorService,
    private readonly explainer: ExplanationService,
  ) {}

  async chat(
    userId: string,
    input: { conversationId?: string | null; message: string },
    now = new Date(),
  ) {
    const conversation = input.conversationId
      ? await this.conversations.owned(userId, input.conversationId)
      : await this.conversations.create(userId, input.message.slice(0, 80));
    const history = await this.conversations.recent(
      conversation.id,
      HISTORY_MESSAGES,
    );
    await this.conversations.addMessage(conversation.id, {
      role: 'USER',
      content: input.message,
    });

    const prefs = await this.prisma.userPreference.findUnique({
      where: { userId },
    });
    const currency = prefs?.defaultCurrency ?? 'GHS';
    const { classification, calls } = await this.classifier.classify(
      input.message,
      { today: formatDateOnly(today(now)), currency },
      history.map((m): AIChatMessage => ({
        role: m.role === 'USER' ? 'user' : 'assistant',
        content: m.content,
      })),
    );
    const plan = planFor(classification);

    let text: string;
    let type: 'FINANCIAL_EXPLANATION' | 'CLARIFICATION' | 'INFORMATION';
    let outcomes: ToolOutcome[] = [];
    let structured: Json = {};
    let missingInformation: string[] = [];
    if (plan.kind === 'TOOLS') {
      for (const call of plan.calls) {
        outcomes.push(
          await this.tools.execute(userId, call.tool, call.args, {
            conversationId: conversation.id,
          }),
        );
      }
      const context = buildExplanationContext(
        input.message,
        classification.intent,
        outcomes,
      );
      const explanation = await this.explainer.explain(context);
      calls.push(...explanation.calls);
      text = explanation.response.answer;
      type = 'FINANCIAL_EXPLANATION';
      structured = {
        facts: context.facts.map((f) => ({
          id: f.id,
          label: f.label,
          value: f.value,
          kind: f.kind,
        })),
        followUpQuestions: explanation.response.followUpQuestions,
        fallback: explanation.fallback,
      };
    } else if (plan.kind === 'CLARIFY') {
      text = plan.text;
      type = 'CLARIFICATION';
      missingInformation = plan.missingInformation;
    } else {
      text = plan.text;
      type = 'INFORMATION';
    }
    const financialResult = primaryResult(outcomes);
    outcomes = outcomes.filter((o) => o.status !== 'OK');

    const reply = await this.conversations.addMessage(conversation.id, {
      role: 'ASSISTANT',
      content: text,
      intent: classification.intent,
      structuredData: {
        type,
        financialResult,
        missingInformation,
        ...structured,
        failedTools: outcomes.map((o) => ({ tool: o.tool, status: o.status })),
      } as Prisma.InputJsonObject,
      model: calls.at(-1)?.model ?? null,
      tokenUsage: usage(calls),
    });
    return { conversation, reply };
  }
}

/** The deterministic result behind the answer, as in spec §20.1. */
function primaryResult(outcomes: readonly ToolOutcome[]): Json | null {
  const first = outcomes.find((o) => o.status === 'OK');
  if (!first || first.status !== 'OK') return null;
  const o = first.output as Json;
  const pick = (type: string, keys: string[]) => ({
    type,
    ...Object.fromEntries(keys.map((k) => [k, o[k] ?? null])),
  });
  switch (first.tool) {
    case 'assess_affordability':
      return pick('AFFORDABILITY', [
        'assessmentId',
        'status',
        'purchaseAmount',
        'currency',
      ]);
    case 'get_cash_flow_forecast':
      return pick('FORECAST', [
        'forecastId',
        'currency',
        'lowestProjectedBalance',
        'shortfallRisk',
        'riskDate',
      ]);
    case 'simulate_financial_scenario':
      return pick('SCENARIO', [
        'scenarioId',
        'currency',
        'scenarioMinimumBalance',
        'difference',
        'scenarioRiskDate',
      ]);
    case 'get_financial_overview':
      return pick('OVERVIEW', [
        'currency',
        'totalLiquidAssets',
        'availableFunds',
        'upcomingObligations',
      ]);
    case 'get_spending_analysis': {
      const b = o.breakdown as Json;
      return {
        type: 'SPENDING',
        currency: b.currency,
        total: b.total,
        startDate: b.startDate,
        endDate: b.endDate,
      };
    }
    default:
      return null;
  }
}

function usage(calls: readonly AIResponseMetadata[]): Prisma.InputJsonObject {
  const total = (k: 'promptTokens' | 'completionTokens') =>
    calls.every((c) => c[k] !== null)
      ? calls.reduce((t, c) => t + (c[k] ?? 0), 0)
      : null;
  return {
    calls: calls.length,
    promptTokens: total('promptTokens'),
    completionTokens: total('completionTokens'),
  };
}
