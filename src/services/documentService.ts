import { PdfExtractor } from './pdfExtractor';
import { EmbeddingService } from './embeddingService';
import { JobMetadataStore } from '../models/jobMetadataStore';
import { PdfExtractionResult } from '../types';

interface DocumentProcessOptions {
  force?: boolean;
}

export class DocumentProcessingService {
  constructor(
    private readonly extractor: PdfExtractor,
    private readonly embeddings: EmbeddingService,
    private readonly jobStore: JobMetadataStore
  ) {}

  async process(jobId: string, buffer: Buffer, options: DocumentProcessOptions = {}): Promise<PdfExtractionResult> {
    const { force = false } = options;
    const extraction = await this.extractor.extract(buffer);
    const job = this.jobStore.ensureJob(jobId);

    if (!force && job.pdfHash === extraction.pdfHash && job.embeddingsReady) {
      return extraction;
    }

    if (force || job.pdfHash !== extraction.pdfHash) {
      await this.embeddings.clear(jobId);
    }

    this.jobStore.setDocument(jobId, extraction.pdfHash, extraction.pages, extraction.fullText, extraction.chunks);
    await this.embeddings.embedChunks(jobId, extraction.chunks);

    return extraction;
  }
}
