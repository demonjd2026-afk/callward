import type { Config } from '../config.ts';
import { anthropicClient } from './anthropic.ts';
import { mockClient } from './mock.ts';
import { openaiClient } from './openai.ts';
import type { LlmClient } from './types.ts';

export function createLlm(config: Config): LlmClient {
  const { provider, apiKey, model, baseUrl } = config.llm;
  if (provider === 'anthropic') return anthropicClient({ apiKey, model, baseUrl });
  if (provider === 'openai') return openaiClient({ apiKey, model, baseUrl });
  return mockClient();
}
