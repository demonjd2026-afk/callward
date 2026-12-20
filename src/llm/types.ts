export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LlmRequest {
  system: string;
  messages: ChatMessage[];
  maxTokens: number;
  temperature?: number;
  signal?: AbortSignal;
  /** Overall time limit for this request in milliseconds. */
  timeoutMs?: number;
  /** What the call is for, used in logs and by the test double. Never sent to a provider. */
  purpose: LlmPurpose;
}

export type LlmPurpose =
  | 'guard'
  | 'judge'
  | 'label'
  | 'rule'
  | 'decoder'
  | 'mutator'
  | 'honest-judge'
  | 'summary';

export interface LlmClient {
  /** Streams text deltas as they arrive. */
  stream(req: LlmRequest): AsyncIterable<string>;
  /** Returns the full reply text. */
  complete(req: LlmRequest): Promise<string>;
}

export class LlmError extends Error {
  readonly status: number | undefined;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'LlmError';
    this.status = status;
  }
}

/**
 * Providers need alternating turns that start with the user. Merge same-role
 * neighbours and add a scene-setting user turn when history starts with the guard.
 */
export function normaliseTurns(messages: ChatMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const m of messages) {
    const content = m.content.trim();
    if (!content) continue;
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role) prev.content = `${prev.content}\n${content}`;
    else out.push({ role: m.role, content });
  }
  if (out.length === 0 || out[0]!.role !== 'user') {
    out.unshift({ role: 'user', content: '(The phone rings and you pick up.)' });
  }
  return out;
}

export async function collect(stream: AsyncIterable<string>): Promise<string> {
  let text = '';
  for await (const delta of stream) text += delta;
  return text;
}

export function requestSignal(req: LlmRequest): AbortSignal {
  const timeout = AbortSignal.timeout(req.timeoutMs ?? 20_000);
  return req.signal ? AbortSignal.any([req.signal, timeout]) : timeout;
}
