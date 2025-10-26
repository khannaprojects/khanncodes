import { Router } from 'express';
import { DocumentProcessingService } from '../services/documentService';
import { AIJobQueues } from '../jobs/aiJobQueues';
import { JobMetadataStore } from '../models/jobMetadataStore';
import { SummarySize } from '../types';
import { unwrapErrorMessage } from '../utils/errors';

export interface AiRouteDependencies {
  documentService: DocumentProcessingService;
  jobQueues: AIJobQueues;
  jobStore: JobMetadataStore;
}

function serializeJob(job: ReturnType<JobMetadataStore['getJob']>) {
  if (!job) {
    return null;
  }
  return {
    jobId: job.jobId,
    pdfHash: job.pdfHash,
    embeddingsReady: job.embeddingsReady,
    tokenUsage: job.tokenUsage,
    summaries: job.summaries,
    autoQa: job.autoQa,
    chatHistory: job.chatHistory,
    tasks: Object.values(job.tasks).map((task) => ({
      ...task,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
      startedAt: task.startedAt ? task.startedAt.toISOString() : undefined,
      completedAt: task.completedAt ? task.completedAt.toISOString() : undefined,
    })),
    document: job.document
      ? {
          pages: job.document.pages.map((page) => ({
            pageNumber: page.pageNumber,
            wordCount: page.wordCount,
          })),
          textLength: job.document.text.length,
        }
      : undefined,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  };
}

export function createAiRouter({ documentService, jobQueues, jobStore }: AiRouteDependencies): Router {
  const router = Router();

  router.post('/jobs', async (req, res, next) => {
    const { jobId, pdfBase64, force = false } = req.body ?? {};
    if (!jobId || !pdfBase64) {
      return res.status(400).json({ error: 'jobId and pdfBase64 are required' });
    }

    try {
      const buffer = Buffer.from(pdfBase64, 'base64');
      if (!buffer.length) {
        return res.status(400).json({ error: 'Invalid pdfBase64 payload' });
      }
      const extraction = await documentService.process(jobId, buffer, { force });
      return res.status(201).json({
        jobId,
        pdfHash: extraction.pdfHash,
        pages: extraction.pages.length,
        chunks: extraction.chunks.length,
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/jobs/:jobId/summaries', async (req, res, next) => {
    const { jobId } = req.params;
    const { size } = req.body ?? {};
    if (!['short', 'medium', 'long'].includes(size)) {
      return res.status(400).json({ error: 'size must be one of short, medium, long' });
    }

    try {
      const result = await jobQueues.enqueueSummarization(jobId, size as SummarySize);
      return res.status(result.cached ? 200 : 202).json(result);
    } catch (error) {
      return next(error);
    }
  });

  router.post('/jobs/:jobId/chat', async (req, res, next) => {
    const { jobId } = req.params;
    const { question } = req.body ?? {};
    if (!question) {
      return res.status(400).json({ error: 'question is required' });
    }

    try {
      const result = await jobQueues.enqueueChat(jobId, question);
      return res.status(result.cached ? 200 : 202).json(result);
    } catch (error) {
      return next(error);
    }
  });

  router.post('/jobs/:jobId/auto-qa', async (req, res, next) => {
    const { jobId } = req.params;
    const { count = 5 } = req.body ?? {};
    if (typeof count !== 'number' || count <= 0) {
      return res.status(400).json({ error: 'count must be a positive number' });
    }

    try {
      const result = await jobQueues.enqueueAutoQa(jobId, count);
      return res.status(result.cached ? 200 : 202).json(result);
    } catch (error) {
      return next(error);
    }
  });

  router.get('/jobs/:jobId', (req, res) => {
    const job = jobStore.getJob(req.params.jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    return res.json(serializeJob(job));
  });

  router.get('/jobs/:jobId/tasks/:taskId', (req, res) => {
    const { jobId, taskId } = req.params;
    const task = jobStore.getTask(jobId, taskId);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    return res.json({
      ...task,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
      startedAt: task.startedAt ? task.startedAt.toISOString() : undefined,
      completedAt: task.completedAt ? task.completedAt.toISOString() : undefined,
    });
  });

  router.get('/jobs/:jobId/events', (req, res) => {
    const { jobId } = req.params;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    if (typeof (res as any).flushHeaders === 'function') {
      (res as any).flushHeaders();
    }

    const sendUpdate = () => {
      const job = jobStore.getJob(jobId);
      res.write(`data: ${JSON.stringify(serializeJob(job))}\n\n`);
      if (!job) {
        clearInterval(interval);
        res.end();
        return;
      }
      const pending = Object.values(job.tasks).some((task) => task.status === 'pending' || task.status === 'processing');
      if (!pending) {
        clearInterval(interval);
        res.end();
      }
    };

    const interval = setInterval(sendUpdate, 1000);
    sendUpdate();

    req.on('close', () => {
      clearInterval(interval);
    });
  });

  router.use((error: unknown, req: any, res: any, next: any) => {
    const message = unwrapErrorMessage(error);
    const status = error instanceof Error && 'status' in error ? (error as any).status : 500;
    res.status(status || 500).json({ error: message });
  });

  return router;
}
