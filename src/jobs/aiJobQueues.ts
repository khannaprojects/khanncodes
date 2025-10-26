import Queue, { Job } from 'bull';
import IORedis from 'ioredis-mock';
import { SummarySize, QAPair } from '../types';
import { SummarizationService } from '../services/summarizationService';
import { ChatWithPdfService } from '../services/chatService';
import { AutoQaService } from '../services/autoQaService';
import { JobMetadataStore } from '../models/jobMetadataStore';
import { unwrapErrorMessage } from '../utils/errors';

interface SummarizeJobData {
  jobId: string;
  size: SummarySize;
  taskId: string;
}

interface ChatJobData {
  jobId: string;
  question: string;
  taskId: string;
}

interface AutoQaJobData {
  jobId: string;
  count: number;
  taskId: string;
}

interface QueueResult {
  taskId: string;
  bullJobId?: Job['id'];
  cached?: boolean;
}

export class AIJobQueues {
  private readonly summarizationQueue: Queue<SummarizeJobData>;
  private readonly chatQueue: Queue<ChatJobData>;
  private readonly autoQaQueue: Queue<AutoQaJobData>;

  constructor(
    private readonly jobStore: JobMetadataStore,
    private readonly summarizationService: SummarizationService,
    private readonly chatService: ChatWithPdfService,
    private readonly autoQaService: AutoQaService
  ) {
    const summarizationRedis = new IORedis();
    const chatRedis = new IORedis();
    const qaRedis = new IORedis();

    const createClient = (redis: IORedis) => (type: string) => {
      switch (type) {
        case 'client':
          return redis;
        case 'subscriber':
          return redis.duplicate();
        default:
          return redis.duplicate();
      }
    };

    this.summarizationQueue = new Queue<SummarizeJobData>('summaries', {
      createClient: createClient(summarizationRedis),
    });
    this.chatQueue = new Queue<ChatJobData>('chat-with-pdf', {
      createClient: createClient(chatRedis),
    });
    this.autoQaQueue = new Queue<AutoQaJobData>('auto-qa', {
      createClient: createClient(qaRedis),
    });

    this.registerProcessors();
  }

  private registerProcessors(): void {
    this.summarizationQueue.process(async (job) => this.handleSummarization(job));
    this.chatQueue.process(async (job) => this.handleChat(job));
    this.autoQaQueue.process(async (job) => this.handleAutoQa(job));
  }

  private async handleSummarization(job: Job<SummarizeJobData>): Promise<string> {
    const { jobId, size, taskId } = job.data;
    this.jobStore.updateTaskStatus(jobId, taskId, 'processing');
    try {
      const summary = await this.summarizationService.generateSummary(jobId, size);
      this.jobStore.setTaskResult(jobId, taskId, { summary, size });
      this.jobStore.updateTaskStatus(jobId, taskId, 'completed');
      return summary;
    } catch (error) {
      const message = unwrapErrorMessage(error);
      this.jobStore.setTaskError(jobId, taskId, message);
      this.jobStore.updateTaskStatus(jobId, taskId, 'failed');
      throw error;
    }
  }

  private async handleChat(job: Job<ChatJobData>): Promise<string> {
    const { jobId, question, taskId } = job.data;
    this.jobStore.updateTaskStatus(jobId, taskId, 'processing');
    try {
      const answer = await this.chatService.askQuestion(jobId, question);
      this.jobStore.setTaskResult(jobId, taskId, { answer, question });
      this.jobStore.updateTaskStatus(jobId, taskId, 'completed');
      return answer;
    } catch (error) {
      const message = unwrapErrorMessage(error);
      this.jobStore.setTaskError(jobId, taskId, message);
      this.jobStore.updateTaskStatus(jobId, taskId, 'failed');
      throw error;
    }
  }

  private async handleAutoQa(job: Job<AutoQaJobData>): Promise<QAPair[]> {
    const { jobId, count, taskId } = job.data;
    this.jobStore.updateTaskStatus(jobId, taskId, 'processing');
    try {
      const pairs = await this.autoQaService.generate(jobId, count);
      this.jobStore.setTaskResult(jobId, taskId, { pairs, count });
      this.jobStore.updateTaskStatus(jobId, taskId, 'completed');
      return pairs;
    } catch (error) {
      const message = unwrapErrorMessage(error);
      this.jobStore.setTaskError(jobId, taskId, message);
      this.jobStore.updateTaskStatus(jobId, taskId, 'failed');
      throw error;
    }
  }

  async enqueueSummarization(jobId: string, size: SummarySize): Promise<QueueResult> {
    const cached = this.jobStore.getSummary(jobId, size);
    const task = this.jobStore.recordTask(jobId, `summary:${size}`, { size });

    if (cached) {
      this.jobStore.setTaskResult(jobId, task.id, { summary: cached, size });
      this.jobStore.updateTaskStatus(jobId, task.id, 'completed');
      return { taskId: task.id, cached: true };
    }

    const bullJob = await this.summarizationQueue.add('summarize', { jobId, size, taskId: task.id }, {
      attempts: 2,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: true,
      removeOnFail: false,
    });

    return { taskId: task.id, bullJobId: bullJob.id };
  }

  async enqueueChat(jobId: string, question: string): Promise<QueueResult> {
    const job = this.jobStore.getJob(jobId);
    const task = this.jobStore.recordTask(jobId, 'chat', { question });

    const cached = job?.chatHistory.find((turn) => turn.question.toLowerCase() === question.toLowerCase());
    if (cached) {
      this.jobStore.setTaskResult(jobId, task.id, { answer: cached.answer, question });
      this.jobStore.updateTaskStatus(jobId, task.id, 'completed');
      return { taskId: task.id, cached: true };
    }

    const bullJob = await this.chatQueue.add('chat', { jobId, question, taskId: task.id }, {
      attempts: 2,
      backoff: { type: 'exponential', delay: 500 },
      removeOnComplete: true,
      removeOnFail: false,
    });

    return { taskId: task.id, bullJobId: bullJob.id };
  }

  async enqueueAutoQa(jobId: string, count: number): Promise<QueueResult> {
    const job = this.jobStore.getJob(jobId);
    const task = this.jobStore.recordTask(jobId, 'auto-qa', { count });

    if (job?.autoQa && job.autoQa.length >= count) {
      this.jobStore.setTaskResult(jobId, task.id, { pairs: job.autoQa.slice(0, count), count });
      this.jobStore.updateTaskStatus(jobId, task.id, 'completed');
      return { taskId: task.id, cached: true };
    }

    const bullJob = await this.autoQaQueue.add('auto-qa', { jobId, count, taskId: task.id }, {
      attempts: 2,
      backoff: { type: 'exponential', delay: 500 },
      removeOnComplete: true,
      removeOnFail: false,
    });

    return { taskId: task.id, bullJobId: bullJob.id };
  }

  async shutdown(): Promise<void> {
    await Promise.all([
      this.summarizationQueue.close(),
      this.chatQueue.close(),
      this.autoQaQueue.close(),
    ]);
  }
}
