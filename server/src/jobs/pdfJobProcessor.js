const pdfService = require('../services/pdf/pdfService');
const { OperationError } = require('../services/pdf/errors');

const SUPPORTED_OPERATIONS = new Set([
  'merge',
  'split',
  'compress',
  'convertPdfToDocx',
  'convertDocxToPdf',
  'imagesToPdf',
  'rotatePages',
  'protectWithPassword',
  'unlockWithPassword',
  'extractImages',
  'reorderPages'
]);

const createPdfJobProcessor = (service = pdfService) => {
  if (!service || typeof service !== 'object') {
    throw new OperationError('A valid PDF service instance is required to create a job processor');
  }

  return async (job) => {
    const { operation, payload } = job.data || {};

    if (!operation || !SUPPORTED_OPERATIONS.has(operation)) {
      throw new OperationError(`Unsupported PDF operation: ${operation}`);
    }

    if (typeof service[operation] !== 'function') {
      throw new OperationError(`PDF service does not implement operation: ${operation}`);
    }

    job.progress({ operation, status: 'started' });

    try {
      const result = await service[operation]({ ...(payload || {}), job });
      job.progress({ operation, status: 'completed' });
      return result;
    } catch (error) {
      job.progress({ operation, status: 'failed', message: error.message });
      throw error;
    }
  };
};

module.exports = createPdfJobProcessor;
