import { readSse } from './sse.ts';
import { LlmError, collect, normaliseTurns, requestSignal } from './types.ts';
import type { LlmClient, LlmRequest } from './types.ts';

export function anthropicClient(opts: { apiKey: string; model: string; baseUrl: string }): LlmClient {
  async function* stream(req: LlmRequest): AsyncIterable<string> {
    const res = await fetch(`${opts.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': opts.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: opts.model,
        max_tokens: req.maxTokens,
        temperature: req.temperature ?? 0.8,
        system: req.system,
        messages: normaliseTurns(req.messages),
        stream: true,
      }),
      signal: requestSignal(req),
    });
    if (!res.ok || !res.body) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new LlmError(`Anthropic request failed (${res.status}): ${detail}`, res.status);
    }
    for await (const ev of readSse(res.body)) {
      if (ev.event === 'error') throw new LlmError(`Anthropic stream error: ${ev.data.slice(0, 300)}`);
      if (ev.event !== 'content_block_delta') continue;
      const payload = JSON.parse(ev.data) as { delta?: { type?: string; text?: string } };
      if (payload.delta?.type === 'text_delta' && payload.delta.text) yield payload.delta.text;
    }
  }
  return { stream, complete: (req) => collect(stream(req)) };
}
