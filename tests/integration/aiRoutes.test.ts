import request from 'supertest';
import { createApp } from '../../src/app';
import { JobMetadataStore } from '../../src/models/jobMetadataStore';
import { InMemoryVectorStore } from '../../src/models/vectorStore';
import { PdfExtractor } from '../../src/services/pdfExtractor';
import { EmbeddingService } from '../../src/services/embeddingService';
import { DocumentProcessingService } from '../../src/services/documentService';
import { SummarizationService } from '../../src/services/summarizationService';
import { ChatWithPdfService } from '../../src/services/chatService';
import { AutoQaService } from '../../src/services/autoQaService';
import { AIJobQueues } from '../../src/jobs/aiJobQueues';
import { OpenAIClient, ChatCompletionPayload, ChatCompletionResult } from '../../src/clients/openaiClient';

type PdfParseFn = Parameters<PdfExtractor['constructor']>[0];

class FakeOpenAIClient implements OpenAIClient {
  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((_text, index) => [index + 0.1, index + 0.2, index + 0.3]);
  }

  async chat(payload: ChatCompletionPayload): Promise<ChatCompletionResult> {
    if (payload.systemPrompt.includes('summaries')) {
      return { text: 'This is a generated summary for testing purposes.' };
    }
    if (payload.systemPrompt.includes('assistant answering questions')) {
      const match = payload.userPrompt.match(/Question: (.*)\n/);
      const question = match ? match[1] : 'unknown question';
      return { text: `Answer for: ${question}` };
    }
    if (payload.systemPrompt.includes('question and answer pairs')) {
      return {
        text: JSON.stringify({
          pairs: [
            { question: 'What is the topic?', answer: 'The document discusses testing.' },
            { question: 'Why use automation?', answer: 'Automation improves reliability.' },
          ],
        }),
      };
    }
    return { text: 'default response' };
  }
}

function createFakePdfParse(): PdfParseFn {
  return (async (_buffer: Buffer, options?: Record<string, unknown>) => {
    const pagerender = options?.pagerender as ((data: any) => Promise<void>) | undefined;
    if (pagerender) {
      await pagerender({
        pageIndex: 0,
        async getTextContent() {
          return { items: [{ str: 'First page of the document focuses on quality assurance strategies and methodologies.' }] };
        },
      });
      await pagerender({
        pageIndex: 1,
        async getTextContent() {
          return { items: [{ str: 'Second page elaborates on tooling, automation, and efficient pipelines for AI evaluation.' }] };
        },
      });
    }
    return { numpages: 2 };
  }) as any;
}

async function waitForTask(store: JobMetadataStore, jobId: string, taskId: string) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const task = store.getTask(jobId, taskId);
      if (!task) {
        reject(new Error('Task not found'));
        return;
      }
      if (task.status === 'completed' || task.status === 'failed') {
        resolve(task);
        return;
      }
      if (Date.now() - start > 5000) {
        reject(new Error('Timed out waiting for task'));
        return;
      }
      setTimeout(check, 50);
    };
    check();
  });
}

describe('AI routes integration', () => {
  const openai = new FakeOpenAIClient();
  const jobStore = new JobMetadataStore();
  const vectorStore = new InMemoryVectorStore();
  const pdfExtractor = new PdfExtractor(createFakePdfParse(), { chunkSize: 12, chunkOverlap: 2 });
  const embeddingService = new EmbeddingService(openai, vectorStore, jobStore);
  const documentService = new DocumentProcessingService(pdfExtractor, embeddingService, jobStore);
  const summarizationService = new SummarizationService(openai, jobStore);
  const chatService = new ChatWithPdfService(openai, embeddingService, jobStore);
  const autoQaService = new AutoQaService(openai, jobStore);
  const jobQueues = new AIJobQueues(jobStore, summarizationService, chatService, autoQaService);
  const app = createApp({ documentService, jobQueues, jobStore });

  afterAll(async () => {
    await jobQueues.shutdown();
  });

  const pdfBase64 = Buffer.from('fake pdf').toString('base64');

  it('processes a PDF, generates summaries, chat responses, and auto QA', async () => {
    const createResponse = await request(app).post('/api/ai/jobs').send({ jobId: 'job-int-1', pdfBase64 });
    expect(createResponse.status).toBe(201);
    expect(createResponse.body.chunks).toBeGreaterThan(0);

    const summaryResponse = await request(app).post('/api/ai/jobs/job-int-1/summaries').send({ size: 'short' });
    expect([200, 202]).toContain(summaryResponse.status);
    const summaryTaskId = summaryResponse.body.taskId;
    const summaryTask: any = await waitForTask(jobStore, 'job-int-1', summaryTaskId);
    expect(summaryTask.status).toBe('completed');
    expect(summaryTask.result.summary).toContain('summary');

    const chatResponse = await request(app).post('/api/ai/jobs/job-int-1/chat').send({ question: 'What does the document focus on?' });
    expect([200, 202]).toContain(chatResponse.status);
    const chatTaskId = chatResponse.body.taskId;
    const chatTask: any = await waitForTask(jobStore, 'job-int-1', chatTaskId);
    expect(chatTask.status).toBe('completed');
    expect(chatTask.result.answer).toContain('Answer for:');

    const qaResponse = await request(app).post('/api/ai/jobs/job-int-1/auto-qa').send({ count: 2 });
    expect([200, 202]).toContain(qaResponse.status);
    const qaTaskId = qaResponse.body.taskId;
    const qaTask: any = await waitForTask(jobStore, 'job-int-1', qaTaskId);
    expect(qaTask.status).toBe('completed');
    expect(Array.isArray(qaTask.result.pairs)).toBe(true);
    expect(qaTask.result.pairs.length).toBeGreaterThan(0);

    const jobStatus = await request(app).get('/api/ai/jobs/job-int-1');
    expect(jobStatus.status).toBe(200);
    expect(jobStatus.body.embeddingsReady).toBe(true);
  });

  it('marks tasks as failed when prerequisites are missing', async () => {
    const response = await request(app).post('/api/ai/jobs/job-missing/summaries').send({ size: 'short' });
    expect([200, 202]).toContain(response.status);
    const taskId = response.body.taskId;
    const task: any = await waitForTask(jobStore, 'job-missing', taskId).catch((error) => {
      throw error;
    });
    expect(task.status).toBe('failed');
    expect(task.error).toContain('Job document has not been processed');
  });
});
