export type SummarySize = 'short' | 'medium' | 'long';

export interface PageMetadata {
  pageNumber: number;
  text: string;
  wordCount: number;
}

export interface PdfChunkMetadata {
  chunkIndex: number;
  pageNumber: number;
  startWordIndex: number;
  endWordIndex: number;
  tokenEstimate: number;
}

export interface PdfChunk {
  id: string;
  text: string;
  pageNumber: number;
  metadata: PdfChunkMetadata;
}

export interface PdfExtractionResult {
  pdfHash: string;
  pages: PageMetadata[];
  chunks: PdfChunk[];
  fullText: string;
}

export type TaskStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface JobTaskRecord {
  id: string;
  type: string;
  status: TaskStatus;
  request: Record<string, unknown>;
  result?: unknown;
  error?: string | null;
  createdAt: Date;
  updatedAt: Date;
  startedAt?: Date;
  completedAt?: Date;
}

export interface ChatTurn {
  question: string;
  answer: string;
  askedAt: Date;
}

export interface QAPair {
  question: string;
  answer: string;
}

export interface VectorRecord {
  id: string;
  jobId: string;
  chunkId: string;
  embedding: number[];
  text: string;
  pageNumber: number;
  metadata: PdfChunkMetadata;
}

export interface JobMetadata {
  jobId: string;
  pdfHash?: string;
  document?: {
    pages: PageMetadata[];
    text: string;
  };
  chunks: PdfChunk[];
  embeddingsReady: boolean;
  summaries: Partial<Record<SummarySize, string>>;
  autoQa?: QAPair[];
  chatHistory: ChatTurn[];
  tasks: Record<string, JobTaskRecord>;
  tokenUsage: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface SummarizationRequest {
  jobId: string;
  size: SummarySize;
}

export interface ChatRequest {
  jobId: string;
  question: string;
}

export interface AutoQaRequest {
  jobId: string;
  count?: number;
}
