const Bull = require('bull');

const config = require('../config');
const logger = require('../logger');

const createQueue = (name, options = {}) => {
  const queue = new Bull(name, {
    redis: config.redis.url,
    settings: {
      lockDuration: 60_000,
      stalledInterval: 30_000,
      ...options.settings
    },
    defaultJobOptions: {
      removeOnComplete: true,
      attempts: 1,
      ...options.defaultJobOptions
    }
  });

  queue.on('error', (error) => {
    logger.error({ err: error, queue: name }, 'Bull queue encountered an error');
  });

  queue.on('failed', (job, error) => {
    logger.error({ err: error, queue: name, jobId: job.id }, 'Bull job failed');
  });

  queue.on('stalled', (job) => {
    logger.warn({ queue: name, jobId: job.id }, 'Bull job stalled');
  });

  return queue;
};

module.exports = createQueue;
