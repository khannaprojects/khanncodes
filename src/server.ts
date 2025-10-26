import { config } from './config/env';
import { createApp } from './app';
import { DefaultOpenAIClient } from './clients/openaiClient';
import { JobMetadataStore } from './models/jobMetadataStore';
import { InMemoryVectorStore, MongoVectorStore } from './models/vectorStore';
import { PdfExtractor } from './services/pdfExtractor';
import { EmbeddingService } from './services/embeddingService';
import { DocumentProcessingService } from './services/documentService';
import { SummarizationService } from './services/summarizationService';
import { ChatWithPdfService } from './services/chatService';
import { AutoQaService } from './services/autoQaService';
import { AIJobQueues } from './jobs/aiJobQueues';

const jobStore = new JobMetadataStore();
const openAIClient = new DefaultOpenAIClient();
const vectorStore = config.mongoUri ? new MongoVectorStore(config.mongoUri) : new InMemoryVectorStore();
const embeddingService = new EmbeddingService(openAIClient, vectorStore, jobStore);
const pdfExtractor = new PdfExtractor();
const documentService = new DocumentProcessingService(pdfExtractor, embeddingService, jobStore);
const summarizationService = new SummarizationService(openAIClient, jobStore);
const chatService = new ChatWithPdfService(openAIClient, embeddingService, jobStore);
const autoQaService = new AutoQaService(openAIClient, jobStore);
const jobQueues = new AIJobQueues(jobStore, summarizationService, chatService, autoQaService);

const app = createApp({ documentService, jobQueues, jobStore });

const port = Number(process.env.PORT ?? 3000);
const server = app.listen(port, () => {
  console.log(`AI backend listening on port ${port}`);
});

const shutdown = async () => {
  await jobQueues.shutdown();
  server.close();
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
