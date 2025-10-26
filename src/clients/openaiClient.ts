import OpenAI from 'openai';
import { config } from '../config/env';
import { AIError, ConfigurationError, RateLimitError } from '../utils/errors';

export interface ChatCompletionPayload {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
  model?: string;
}

export interface ChatCompletionResult {
  text: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export interface OpenAIClient {
  embed(texts: string[], model?: string): Promise<number[][]>;
  chat(payload: ChatCompletionPayload): Promise<ChatCompletionResult>;
}

function resolveError(error: unknown): never {
  if (typeof error === 'object' && error !== null) {
    const err = error as Record<string, unknown>;
    const status = (err.status ?? err['responseStatus']) as number | undefined;
    const message = (err['message'] ?? err['error'] ?? err['response']) as string | undefined;
    if (status === 429) {
      const retryAfter = err['headers'] && typeof err['headers'] === 'object' ? Number((err['headers'] as Record<string, unknown>)['retry-after']) : undefined;
      throw new RateLimitError(message ?? 'OpenAI rate limit exceeded', retryAfter);
    }
    if (typeof status === 'number' && status >= 400) {
      throw new AIError(message ?? `OpenAI API error: ${status}`);
    }
  }

  throw error instanceof Error ? error : new AIError('Unknown OpenAI error');
}

export class DefaultOpenAIClient implements OpenAIClient {
  private client: OpenAI | null;

  constructor(apiKey: string = config.openAIApiKey) {
    if (!apiKey) {
      this.client = null;
    } else {
      this.client = new OpenAI({ apiKey });
    }
  }

  private ensureClient(): OpenAI {
    if (!this.client) {
      throw new ConfigurationError('OpenAI API key missing. Set OPENAI_API_KEY.');
    }
    return this.client;
  }

  async embed(texts: string[], model: string = config.embeddingModel): Promise<number[][]> {
    try {
      const client = this.ensureClient();
      const response = await client.embeddings.create({
        model,
        input: texts,
      });
      return response.data.map((item) => item.embedding);
    } catch (error) {
      resolveError(error);
    }
  }

  async chat(payload: ChatCompletionPayload): Promise<ChatCompletionResult> {
    try {
      const client = this.ensureClient();
      const response = await client.chat.completions.create({
        model: payload.model ?? config.chatModel,
        messages: [
          { role: 'system', content: payload.systemPrompt },
          { role: 'user', content: payload.userPrompt },
        ],
        temperature: payload.temperature ?? 0.2,
        max_tokens: payload.maxTokens ?? config.maxCompletionTokens,
      });

      const text = response.choices[0]?.message?.content?.trim() ?? '';
      const usage = response.usage
        ? {
            promptTokens: response.usage.prompt_tokens,
            completionTokens: response.usage.completion_tokens,
            totalTokens: response.usage.total_tokens,
          }
        : undefined;

      return { text, usage };
    } catch (error) {
      resolveError(error);
    }
  }
}
