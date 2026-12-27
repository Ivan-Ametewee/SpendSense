import request from 'supertest';
import {
  AI_MODEL_PROVIDER,
  type AIModelProvider,
  type AIRequest,
} from '../../src/modules/ai-coach/domain/ai-model.js';
import { createApiApp } from './api-app.js';

/** Classifications by question; explanations as set per test. */
const intents: Record<string, object> = {};
let explanation: object = {
  answer: 'Here is what your records show.',
  citedFacts: [],
};
const seen: AIRequest[] = [];
const fake: AIModelProvider = {
  complete: (r: AIRequest) => {
    seen.push(r);
    const question = r.messages.at(-1)!.content;
    const reply =
      r.purpose === 'intent'
        ? (intents[question] ?? { intent: 'UNSUPPORTED' })
        : explanation;
    return Promise.resolve({
      content: JSON.stringify(reply),
      metadata: {
        purpose: r.purpose,
        model: 'fake/model',
        latencyMs: 5,
        promptTokens: 10,
        completionTokens: 4,
      },
    });
  },
};

let ctx: Awaited<ReturnType<typeof createApiApp>>;
beforeAll(async () => {
  ctx = await createApiApp({ overrides: [[AI_MODEL_PROVIDER, fake]] });
});
afterAll(() => ctx.close());

const http = () => request(ctx.app.getHttpServer());
type User = Awaited<ReturnType<typeof ctx.newUser>>;
const as = (u: User, r: request.Test) =>
  r.set('Authorization', `Bearer ${u.token}`);
const DAY = 86_400_000;
const day = (offset: number) =>
  new Date(Math.floor(Date.now() / DAY) * DAY + offset * DAY)
    .toISOString()
    .slice(0, 10);

/** 250000 in MoMo; rent 100000 on day 13. */
async function household() {
  const me = await ctx.newUser();
  await as(me, http().post('/api/v1/users/me')).send({}).expect(201);
  const post = (path: string, body: object) =>
    as(me, http().post(path)).send(body).expect(201);
  await post('/api/v1/accounts', {
    name: 'MoMo',
    accountType: 'MOBILE_MONEY',
    currency: 'GHS',
    openingBalance: '250000',
  });
  await post('/api/v1/commitments', {
    name: 'Rent',
    amount: '100000',
    currency: 'GHS',
    frequency: 'ONE_TIME',
    nextDueDate: day(13),
  });
  return me;
}
const chat = (me: User, message: string, conversationId?: string) =>
  as(me, http().post('/api/v1/ai-coach/chat'))
    .send({ message, conversationId })
    .expect(200)
    .then((r) => r.body.data);

describe('AI chat endpoint (Task 8.5.7)', () => {
  it('answers an affordability question with the engine’s result (spec 20.1)', async () => {
    const me = await household();
    intents['Can I afford a GH₵800 phone?'] = {
      intent: 'AFFORDABILITY_CHECK',
      entities: { amount: '800', date: day(1), description: 'phone' },
    };
    explanation = {
      answer:
        'Buying it is possible with caution: your balance is projected to dip to GHS 700.00 when rent is due. This is a projection.',
      citedFacts: ['F1', 'F5'],
      followUpQuestions: ['What if I wait until next month?'],
    };
    const r = await chat(me, 'Can I afford a GH₵800 phone?');
    expect(r).toMatchObject({
      conversationId: expect.any(String),
      messageId: expect.any(String),
      intent: 'AFFORDABILITY_CHECK',
      response: {
        text: explanation['answer' as keyof typeof explanation],
        type: 'FINANCIAL_EXPLANATION',
      },
      financialResult: {
        type: 'AFFORDABILITY',
        assessmentId: expect.any(String),
        status: 'POSSIBLE_WITH_CAUTION',
        purchaseAmount: '80000',
        currency: 'GHS',
      },
      followUpQuestions: ['What if I wait until next month?'],
      requiresMoreInformation: false,
    });
    expect(r.supportingFacts).toContainEqual({
      id: 'F5',
      label: 'Lowest projected balance after the purchase',
      value: 'GHS 700.00',
      kind: 'PROJECTED',
    });
    const stored = await ctx.prisma.affordabilityAssessment.findUniqueOrThrow({
      where: { id: r.financialResult.assessmentId },
    });
    expect(stored.userId).toBe(me.id);
  });

  it('never shows an invented figure', async () => {
    const me = await household();
    intents['How am I doing?'] = { intent: 'FINANCIAL_SUMMARY' };
    explanation = { answer: 'You have GHS 99,999.00 saved!', citedFacts: [] };
    const r = await chat(me, 'How am I doing?');
    expect(r.response.text).not.toContain('99,999');
    expect(r.response.text).toContain(
      'Cash, bank and Mobile Money balance: GHS 2500.00 (recorded)',
    );
    expect(r.financialResult).toMatchObject({
      type: 'OVERVIEW',
      totalLiquidAssets: '250000',
    });
  });

  it('asks for missing details (spec 20.3) and handles unsupported questions', async () => {
    const me = await household();
    intents['Can I afford a new apartment?'] = {
      intent: 'AFFORDABILITY_CHECK',
      entities: { description: 'apartment' },
    };
    const clarify = await chat(me, 'Can I afford a new apartment?');
    expect(clarify).toMatchObject({
      response: { type: 'CLARIFICATION' },
      requiresMoreInformation: true,
      missingInformation: ['purchaseAmount'],
      financialResult: null,
    });
    const other = await chat(me, 'Write me a poem');
    expect(other).toMatchObject({
      intent: 'UNSUPPORTED',
      response: { type: 'INFORMATION' },
      financialResult: null,
    });
  });

  it('validates the message', async () => {
    const me = await household();
    await as(me, http().post('/api/v1/ai-coach/chat'))
      .send({ message: '' })
      .expect(400);
    await as(me, http().post('/api/v1/ai-coach/chat'))
      .send({ message: 'x'.repeat(1001) })
      .expect(400);
  });
});

describe('conversations (Tasks 8.5.1-8.5.6, 8.5.8)', () => {
  it('keeps multiple conversations with their messages, in order', async () => {
    const me = await household();
    intents['How am I doing?'] = { intent: 'FINANCIAL_SUMMARY' };
    explanation = { answer: 'Here is what your records show.', citedFacts: [] };
    const first = await chat(me, 'How am I doing?');
    await chat(me, 'Write me a poem', first.conversationId);
    const created = await as(me, http().post('/api/v1/ai-coach/conversations'))
      .send({ title: 'Rent planning' })
      .expect(201);
    const list = (
      await as(me, http().get('/api/v1/ai-coach/conversations')).expect(200)
    ).body.data;
    expect(
      list.map((c: { conversationId: string }) => c.conversationId),
    ).toEqual([created.body.data.conversationId, first.conversationId]);
    expect(list[1].title).toBe('How am I doing?');
    const messages = (
      await as(
        me,
        http().get(
          `/api/v1/ai-coach/conversations/${first.conversationId}/messages`,
        ),
      ).expect(200)
    ).body.data;
    expect(
      messages.map((m: { role: string; type: string | null }) => [
        m.role,
        m.type,
      ]),
    ).toEqual([
      ['USER', null],
      ['ASSISTANT', 'FINANCIAL_EXPLANATION'],
      ['USER', null],
      ['ASSISTANT', 'INFORMATION'],
    ]);
    const stored = await ctx.prisma.aIMessage.findUniqueOrThrow({
      where: { id: messages[1].messageId },
    });
    expect(stored).toMatchObject({
      model: 'fake/model',
      tokenUsage: { calls: 2, promptTokens: 20, completionTokens: 8 },
    });
  });

  it('uses earlier turns for context, labelled as unverified', async () => {
    const me = await household();
    intents['How am I doing?'] = { intent: 'FINANCIAL_SUMMARY' };
    const first = await chat(me, 'How am I doing?');
    seen.length = 0;
    await chat(me, 'And next month?', first.conversationId);
    const classify = seen.find((r) => r.purpose === 'intent')!;
    expect(classify.messages.map((m) => m.role)).toEqual([
      'system',
      'system',
      'user',
      'assistant',
      'user',
    ]);
    expect(classify.messages[1].content).toContain('not verified records');
  });

  it('isolates conversations by user and deletes them for good', async () => {
    const me = await household();
    const other = await household();
    const c = await chat(me, 'Write me a poem');
    await as(
      other,
      http().get(`/api/v1/ai-coach/conversations/${c.conversationId}/messages`),
    ).expect(404);
    await as(other, http().post('/api/v1/ai-coach/chat'))
      .send({ message: 'hi', conversationId: c.conversationId })
      .expect(404);
    await as(
      other,
      http().delete(`/api/v1/ai-coach/conversations/${c.conversationId}`),
    ).expect(404);
    expect(
      (
        await as(other, http().get('/api/v1/ai-coach/conversations')).expect(
          200,
        )
      ).body.data,
    ).toEqual([]);
    const del = await as(
      me,
      http().delete(`/api/v1/ai-coach/conversations/${c.conversationId}`),
    ).expect(200);
    expect(del.body.data).toEqual({
      conversationId: c.conversationId,
      deleted: true,
    });
    expect(
      await ctx.prisma.aIMessage.count({
        where: { conversationId: c.conversationId },
      }),
    ).toBe(0);
  });
});
