import { readSse } from './sse.ts';
import { LlmError, collect, normaliseTurns, requestSignal } from './types.ts';
import type { LlmClient, LlmRequest } from './types.ts';

/** Works with OpenAI and any endpoint that speaks the Chat Completions API. */
export function openaiClient(opts: { apiKey: string; model: string; baseUrl: string }): LlmClient {
  async function* stream(req: LlmRequest): AsyncIterable<string> {
    const res = await fetch(`${opts.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${opts.apiKey}`,
      },
      body: JSON.stringify({
        model: opts.model,
        max_completion_tokens: req.maxTokens,
        temperature: req.temperature ?? 0.8,
        stream: true,
        messages: [{ role: 'system', content: req.system }, ...normaliseTurns(req.messages)],
      }),
      signal: requestSignal(req),
    });
    if (!res.ok || !res.body) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new LlmError(`OpenAI request failed (${res.status}): ${detail}`, res.status);
    }
    for await (const ev of readSse(res.body)) {
      if (ev.data === '[DONE]') return;
      const payload = JSON.parse(ev.data) as { choices?: { delta?: { content?: string } }[] };
      const text = payload.choices?.[0]?.delta?.content;
      if (text) yield text;
    }
  }
  return { stream, complete: (req) => collect(stream(req)) };
}
