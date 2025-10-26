const { z } = require('zod');

const config = require('../config');
const pdfService = require('../services/pdf/pdfService');
const createPdfJobProcessor = require('./pdfJobProcessor');
const aiService = require('../services/aiService');

const pdfProcessor = createPdfJobProcessor(pdfService);

const referenceSchema = z
  .object({
    id: z.string().min(1)
  })
  .catchall(z.any());

const pdfMergeSchema = z
  .object({
    inputRefs: z.array(referenceSchema).min(2, 'At least two PDF references are required'),
    outputName: z.string().optional()
  })
  .passthrough();

const pdfSplitSchema = z
  .object({
    inputRef: referenceSchema,
    pageGroups: z.array(z.union([z.number().int(), z.string()])).optional(),
    outputName: z.string().optional()
  })
  .passthrough();

const aiSummarizeSchema = z
  .object({
    text: z.string().min(1, 'Text is required for summarization'),
    maxSentences: z.number().int().min(1).max(10).optional()
  })
  .passthrough();

const pdfQueueName = config.pdfTools.queue.name;
const aiQueueName = config.jobs?.aiQueue?.name || 'ai-tasks';

const jobDefinitions = [
  {
    type: 'pdf:merge',
    label: 'Merge PDFs',
    queueName: pdfQueueName,
    operation: 'merge',
    payloadSchema: pdfMergeSchema,
    buildJobData: (payload = {}) => ({
      operation: 'merge',
      payload
    }),
    processor: pdfProcessor,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5_000
      }
    }
  },
  {
    type: 'pdf:split',
    label: 'Split PDF',
    queueName: pdfQueueName,
    operation: 'split',
    payloadSchema: pdfSplitSchema,
    buildJobData: (payload = {}) => ({
      operation: 'split',
      payload
    }),
    processor: pdfProcessor,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5_000
      }
    }
  },
  {
    type: 'ai:summarize',
    label: 'Summarize Text',
    queueName: aiQueueName,
    operation: 'summarize',
    payloadSchema: aiSummarizeSchema,
    buildJobData: (payload = {}) => ({
      payload
    }),
    processor: async (job) => aiService.summarize({ ...(job.data.payload || {}), job }),
    defaultJobOptions: {
      attempts: 2,
      backoff: {
        type: 'fixed',
        delay: 2_000
      }
    }
  }
];

const getJobDefinition = (type) => jobDefinitions.find((definition) => definition.type === type);
const listJobTypes = () => jobDefinitions.map((definition) => definition.type);

module.exports = {
  jobDefinitions,
  getJobDefinition,
  listJobTypes
};
