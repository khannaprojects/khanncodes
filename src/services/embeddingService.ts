import { OpenAIClient } from '../clients/openaiClient';
import { config } from '../config/env';
import { JobMetadataStore } from '../models/jobMetadataStore';
import { VectorStore } from '../models/vectorStore';
import { PdfChunk, VectorRecord } from '../types';
import { truncateToTokenLimit } from '../utils/tokenizer';

function cosineSimilarity(a: number[], b: number[]): number {
  const minLength = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < minLength; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) {
    return 0;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export class EmbeddingService {
  constructor(
    private readonly openai: OpenAIClient,
    private readonly vectorStore: VectorStore,
    private readonly jobStore: JobMetadataStore
  ) {}

  async embedChunks(jobId: string, chunks: PdfChunk[]): Promise<void> {
    const pendingChunks: PdfChunk[] = [];
    for (const chunk of chunks) {
      const exists = await this.vectorStore.hasVector(jobId, chunk.id);
      if (!exists) {
        pendingChunks.push(chunk);
      }
    }

    if (!pendingChunks.length) {
      this.jobStore.setEmbeddingsReady(jobId);
      return;
    }

    const truncatedTexts = pendingChunks.map((chunk) => truncateToTokenLimit(chunk.text, config.maxPromptTokens));
    const embeddings = await this.openai.embed(truncatedTexts);

    const records: VectorRecord[] = embeddings.map((embedding, index) => {
      const chunk = pendingChunks[index];
      return {
        id: `${jobId}:${chunk.id}`,
        jobId,
        chunkId: chunk.id,
        embedding,
        text: chunk.text,
        pageNumber: chunk.pageNumber,
        metadata: chunk.metadata,
      };
    });

    await this.vectorStore.saveVectors(records);
    truncatedTexts.forEach((text) => this.jobStore.incrementTokenUsage(jobId, text));
    this.jobStore.setEmbeddingsReady(jobId);
  }

  async embedQuery(question: string): Promise<number[]> {
    const embedding = await this.openai.embed([truncateToTokenLimit(question, config.maxPromptTokens)]);
    return embedding[0];
  }

  async findRelevantChunks(jobId: string, queryEmbedding: number[], topK = 3): Promise<VectorRecord[]> {
    const vectors = await this.vectorStore.getVectors(jobId);
    const ranked = vectors
      .map((record) => ({
        record,
        similarity: cosineSimilarity(record.embedding, queryEmbedding),
      }))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, topK)
      .map((item) => item.record);
    return ranked;
  }

  async clear(jobId: string): Promise<void> {
    await this.vectorStore.clear(jobId);
  }
}
