import { OpenAIClient } from '../clients/openaiClient';
import { config } from '../config/env';
import { JobMetadataStore } from '../models/jobMetadataStore';
import { CHAT_SYSTEM_PROMPT, buildChatUserPrompt } from '../utils/prompts';
import { AIError } from '../utils/errors';
import { EmbeddingService } from './embeddingService';

export class ChatWithPdfService {
  constructor(
    private readonly openai: OpenAIClient,
    private readonly embeddings: EmbeddingService,
    private readonly jobStore: JobMetadataStore
  ) {}

  async askQuestion(jobId: string, question: string): Promise<string> {
    const job = this.jobStore.getJob(jobId);
    if (!job || !job.embeddingsReady) {
      throw new AIError('Embeddings are not ready for this job.');
    }

    const cached = job.chatHistory.find((turn) => turn.question.toLowerCase() === question.toLowerCase());
    if (cached) {
      return cached.answer;
    }

    const queryEmbedding = await this.embeddings.embedQuery(question);
    const relevantChunks = await this.embeddings.findRelevantChunks(jobId, queryEmbedding, 4);

    if (!relevantChunks.length) {
      throw new AIError('Unable to find relevant context for the provided question.');
    }

    const context = relevantChunks
      .map((chunk) => `Page ${chunk.pageNumber} [${chunk.metadata.startWordIndex}-${chunk.metadata.endWordIndex}]: ${chunk.text}`)
      .join('\n---\n');

    const response = await this.openai.chat({
      systemPrompt: CHAT_SYSTEM_PROMPT,
      userPrompt: buildChatUserPrompt(question, context),
      temperature: 0.2,
      maxTokens: config.maxCompletionTokens,
    });

    const answer = response.text.trim();
    this.jobStore.appendChatHistory(jobId, question, answer);
    this.jobStore.incrementTokenUsage(jobId, context);
    this.jobStore.incrementTokenUsage(jobId, question);
    return answer;
  }
}
