interface StoredConversation {
  id: string;
  title: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredMessage {
  id: string;
  role: string;
  content: string;
  intent: string | null;
  structuredData: unknown;
  createdAt: Date;
}

interface ReplyData {
  type: string;
  financialResult: unknown;
  missingInformation: string[];
  facts?: unknown[];
  followUpQuestions?: string[];
}

export function toConversationView(c: StoredConversation) {
  return {
    conversationId: c.id,
    title: c.title,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

/** A stored message; assistant replies carry their supporting data. */
export function toMessageView(m: StoredMessage) {
  const d = (m.structuredData ?? null) as ReplyData | null;
  return {
    messageId: m.id,
    role: m.role,
    content: m.content,
    intent: m.intent,
    type: d?.type ?? null,
    financialResult: d?.financialResult ?? null,
    supportingFacts: d?.facts ?? [],
    createdAt: m.createdAt,
  };
}

/** The chat reply (spec §20.1, §20.3). */
export function toChatView(conversationId: string, m: StoredMessage) {
  const d = m.structuredData as ReplyData;
  return {
    conversationId,
    messageId: m.id,
    intent: m.intent,
    response: { text: m.content, type: d.type },
    /** From the deterministic engines, never the model's text. */
    financialResult: d.financialResult,
    /** The verified figures behind the text, each labelled by kind. */
    supportingFacts: d.facts ?? [],
    followUpQuestions: d.followUpQuestions ?? [],
    requiresMoreInformation: d.type === 'CLARIFICATION',
    missingInformation: d.missingInformation,
    createdAt: m.createdAt,
  };
}
