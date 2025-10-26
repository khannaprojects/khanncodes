import { OpenAIClient } from '../clients/openaiClient';
import { config } from '../config/env';
import { JobMetadataStore } from '../models/jobMetadataStore';
import { SummarySize } from '../types';
import { SUMMARY_SYSTEM_PROMPT, SUMMARY_USER_PROMPTS } from '../utils/prompts';
import { truncateToTokenLimit } from '../utils/tokenizer';
import { AIError } from '../utils/errors';

export class SummarizationService {
  constructor(private readonly openai: OpenAIClient, private readonly jobStore: JobMetadataStore) {}

  async generateSummary(jobId: string, size: SummarySize): Promise<string> {
    const job = this.jobStore.getJob(jobId);
    if (!job || !job.document) {
      throw new AIError('Job document has not been processed for summarization.');
    }

    const cached = job.summaries[size];
    if (cached) {
      return cached;
    }

    const text = truncateToTokenLimit(job.document.text, config.maxPromptTokens);
    const prompt = `${SUMMARY_USER_PROMPTS[size]}\n\n${text}`;
    const response = await this.openai.chat({
      systemPrompt: SUMMARY_SYSTEM_PROMPT,
      userPrompt: prompt,
      maxTokens: size === 'long' ? config.maxCompletionTokens : Math.floor(config.maxCompletionTokens * 0.6),
      temperature: size === 'short' ? 0.2 : 0.3,
    });

    const summary = response.text.trim();
    this.jobStore.cacheSummary(jobId, size, summary);
    this.jobStore.incrementTokenUsage(jobId, text);

    return summary;
  }
}
