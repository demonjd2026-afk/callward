import { readSse } from './sse.ts';
import { LlmError, collect, normaliseTurns, requestSignal } from './types.ts';
import type { LlmClient, LlmRequest } from './types.ts';

export function anthropicClient(opts: { apiKey: string; model: string; baseUrl: string }): LlmClient {
  // Newer models refuse a temperature setting. Send it until one says so, then stop.
  let sendTemperature = true;

  function post(req: LlmRequest, signal: AbortSignal): Promise<Response> {
    return fetch(`${opts.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': opts.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: opts.model,
        max_tokens: req.maxTokens,
        ...(sendTemperature ? { temperature: req.temperature ?? 0.8 } : {}),
        system: req.system,
        messages: normaliseTurns(req.messages),
        stream: true,
      }),
      signal,
    });
  }

  async function* stream(req: LlmRequest): AsyncIterable<string> {
    const signal = requestSignal(req);
    let res = await post(req, signal);
    let detail = res.ok ? '' : (await res.text().catch(() => '')).slice(0, 300);
    if (res.status === 400 && sendTemperature && /temperature/i.test(detail)) {
      sendTemperature = false;
      res = await post(req, signal);
      detail = res.ok ? '' : (await res.text().catch(() => '')).slice(0, 300);
    }
    if (!res.ok || !res.body) {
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
