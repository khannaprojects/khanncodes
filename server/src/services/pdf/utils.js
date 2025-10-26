const path = require('path');

const mimeByExtension = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg'
};

const emitJobProgress = (job, payload = {}) => {
  if (!job || typeof job.progress !== 'function') {
    return;
  }

  try {
    job.progress(payload);
  } catch (error) {
    // Swallow job progress errors but log if logger is attached
    if (job.logger && typeof job.logger.error === 'function') {
      job.logger.error({ err: error, payload }, 'Failed to emit job progress');
    }
  }
};

const createStepEmitter = (job, { operation, totalSteps }) => {
  if (!job || typeof job.progress !== 'function' || !totalSteps) {
    return () => {};
  }

  let step = 0;

  return (message, extra = {}) => {
    step += 1;
    emitJobProgress(job, {
      operation,
      step,
      totalSteps,
      message,
      ...extra
    });
  };
};

const sanitizeFileName = (filename) => {
  if (!filename) {
    return 'file';
  }

  return filename.replace(/[^a-zA-Z0-9-_\.]+/g, '_');
};

const deriveFilename = ({ baseName, suffix, extension }) => {
  const safeBase = sanitizeFileName(baseName || 'file');
  const safeSuffix = suffix ? `_${sanitizeFileName(suffix)}` : '';
  const normalizedExt = normalizeExtension(extension);

  return `${safeBase}${safeSuffix}${normalizedExt}`;
};

const normalizeExtension = (extension) => {
  if (!extension) {
    return '';
  }

  if (extension.startsWith('.')) {
    return extension;
  }

  return `.${extension}`;
};

const resolveMimeType = (extension) => {
  if (!extension) {
    return undefined;
  }

  const key = extension.replace('.', '').toLowerCase();
  return mimeByExtension[key];
};

const normalizePageGroups = (pageGroups, pageCount) => {
  if (!pageGroups || pageGroups.length === 0) {
    return Array.from({ length: pageCount }, (_, index) => [index + 1]);
  }

  return pageGroups.map((group) => {
    if (Array.isArray(group)) {
      return group;
    }

    if (typeof group === 'string') {
      const [start, end] = group
        .split('-')
        .map((value) => parseInt(value.trim(), 10))
        .filter((value) => !Number.isNaN(value));

      if (!start) {
        throw new Error(`Invalid page range: ${group}`);
      }

      if (!end) {
        return [start];
      }

      const direction = start <= end ? 1 : -1;
      const length = Math.abs(end - start) + 1;

      return Array.from({ length }, (_, offset) => start + direction * offset);
    }

    if (typeof group === 'number') {
      return [group];
    }

    throw new Error(`Unsupported page group: ${group}`);
  });
};

const normalizeReorder = (order, pageCount) => {
  if (!order || order.length === 0) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }

  const normalized = order.map((entry) => {
    if (typeof entry === 'number') {
      return entry;
    }

    const parsed = parseInt(entry, 10);

    if (Number.isNaN(parsed)) {
      throw new Error(`Invalid page order entry: ${entry}`);
    }

    return parsed;
  });

  return normalized;
};

const ensureWithinRange = (values, pageCount) => {
  const max = Math.max(...values);
  const min = Math.min(...values);

  if (min < 1 || max > pageCount) {
    throw new Error(`Page values must be within 1 and ${pageCount}`);
  }
};

const getBaseNameFromPath = (filePath) => path.parse(filePath).name;

module.exports = {
  emitJobProgress,
  createStepEmitter,
  deriveFilename,
  normalizeExtension,
  resolveMimeType,
  normalizePageGroups,
  normalizeReorder,
  ensureWithinRange,
  sanitizeFileName,
  getBaseNameFromPath
};
