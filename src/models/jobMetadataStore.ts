import { JobMetadata, JobTaskRecord, PdfChunk, PageMetadata, QAPair, SummarySize, TaskStatus } from '../types';
import { estimateTokens } from '../utils/tokenizer';
import crypto from 'crypto';

function now(): Date {
  return new Date();
}

function createTaskId(type: string): string {
  return `${type}-${crypto.randomUUID()}`;
}

function createEmptyJob(jobId: string): JobMetadata {
  return {
    jobId,
    chunks: [],
    summaries: {},
    chatHistory: [],
    tasks: {},
    tokenUsage: 0,
    embeddingsReady: false,
    createdAt: now(),
    updatedAt: now(),
  };
}

export class JobMetadataStore {
  private readonly jobs = new Map<string, JobMetadata>();

  ensureJob(jobId: string): JobMetadata {
    if (!this.jobs.has(jobId)) {
      this.jobs.set(jobId, createEmptyJob(jobId));
    }
    return this.jobs.get(jobId)!;
  }

  getJob(jobId: string): JobMetadata | undefined {
    return this.jobs.get(jobId);
  }

  setDocument(jobId: string, pdfHash: string, pages: PageMetadata[], fullText: string, chunks: PdfChunk[]): JobMetadata {
    const job = this.ensureJob(jobId);
    job.pdfHash = pdfHash;
    job.document = { pages, text: fullText };
    job.chunks = chunks;
    job.embeddingsReady = false;
    job.updatedAt = now();
    return job;
  }

  setEmbeddingsReady(jobId: string): void {
    const job = this.ensureJob(jobId);
    job.embeddingsReady = true;
    job.updatedAt = now();
  }

  cacheSummary(jobId: string, size: SummarySize, summary: string): void {
    const job = this.ensureJob(jobId);
    job.summaries[size] = summary;
    job.updatedAt = now();
  }

  getSummary(jobId: string, size: SummarySize): string | undefined {
    return this.ensureJob(jobId).summaries[size];
  }

  recordTask(jobId: string, type: string, request: Record<string, unknown>): JobTaskRecord {
    const job = this.ensureJob(jobId);
    const taskId = createTaskId(type);
    const task: JobTaskRecord = {
      id: taskId,
      type,
      status: 'pending',
      request,
      createdAt: now(),
      updatedAt: now(),
    };
    job.tasks[taskId] = task;
    job.updatedAt = now();
    return task;
  }

  updateTaskStatus(jobId: string, taskId: string, status: TaskStatus): void {
    const job = this.ensureJob(jobId);
    const task = job.tasks[taskId];
    if (!task) {
      throw new Error(`Task ${taskId} not found for job ${jobId}`);
    }
    task.status = status;
    if (status === 'processing') {
      task.startedAt = now();
    }
    if (status === 'completed' || status === 'failed') {
      task.completedAt = now();
    }
    task.updatedAt = now();
    job.updatedAt = now();
  }

  setTaskResult(jobId: string, taskId: string, result: unknown): void {
    const job = this.ensureJob(jobId);
    const task = job.tasks[taskId];
    if (!task) {
      throw new Error(`Task ${taskId} not found for job ${jobId}`);
    }
    task.result = result;
    task.error = undefined;
    task.updatedAt = now();
    job.updatedAt = now();
  }

  setTaskError(jobId: string, taskId: string, errorMessage: string): void {
    const job = this.ensureJob(jobId);
    const task = job.tasks[taskId];
    if (!task) {
      throw new Error(`Task ${taskId} not found for job ${jobId}`);
    }
    task.error = errorMessage;
    task.result = undefined;
    task.updatedAt = now();
    job.updatedAt = now();
  }

  appendChatHistory(jobId: string, question: string, answer: string): void {
    const job = this.ensureJob(jobId);
    job.chatHistory.push({ question, answer, askedAt: now() });
    job.updatedAt = now();
  }

  setAutoQa(jobId: string, pairs: QAPair[]): void {
    const job = this.ensureJob(jobId);
    job.autoQa = pairs;
    job.updatedAt = now();
  }

  incrementTokenUsage(jobId: string, text: string): void {
    const job = this.ensureJob(jobId);
    job.tokenUsage += estimateTokens(text);
    job.updatedAt = now();
  }

  getTask(jobId: string, taskId: string): JobTaskRecord | undefined {
    const job = this.getJob(jobId);
    return job?.tasks[taskId];
  }

  listTasks(jobId: string): JobTaskRecord[] {
    const job = this.ensureJob(jobId);
    return Object.values(job.tasks);
  }
}
