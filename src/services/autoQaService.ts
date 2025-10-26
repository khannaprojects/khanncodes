import { OpenAIClient } from '../clients/openaiClient';
import { config } from '../config/env';
import { JobMetadataStore } from '../models/jobMetadataStore';
import { QAPair } from '../types';
import { QA_SYSTEM_PROMPT, buildAutoQaPrompt } from '../utils/prompts';
import { truncateToTokenLimit } from '../utils/tokenizer';
import { AIError } from '../utils/errors';

function parseQaPairs(raw: string): QAPair[] {
  const trimmed = raw.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed as QAPair[];
    }
    if (parsed && Array.isArray(parsed.pairs)) {
      return parsed.pairs as QAPair[];
    }
  } catch (error) {
    const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return parseQaPairs(jsonMatch[0]);
    }
  }
  throw new AIError('Unable to parse question and answer pairs from OpenAI response.');
}

export class AutoQaService {
  constructor(private readonly openai: OpenAIClient, private readonly jobStore: JobMetadataStore) {}

  async generate(jobId: string, count = 5): Promise<QAPair[]> {
    const job = this.jobStore.getJob(jobId);
    if (!job || !job.document) {
      throw new AIError('Job document has not been processed for question generation.');
    }

    if (job.autoQa && job.autoQa.length >= count) {
      return job.autoQa.slice(0, count);
    }

    const content = truncateToTokenLimit(job.document.text, config.maxPromptTokens);
    const prompt = buildAutoQaPrompt(content, count);

    const response = await this.openai.chat({
      systemPrompt: QA_SYSTEM_PROMPT,
      userPrompt: prompt,
      temperature: 0.3,
      maxTokens: config.maxCompletionTokens,
    });

    const pairs = parseQaPairs(response.text);
    this.jobStore.setAutoQa(jobId, pairs);
    this.jobStore.incrementTokenUsage(jobId, content);

    return pairs.slice(0, count);
  }
}
