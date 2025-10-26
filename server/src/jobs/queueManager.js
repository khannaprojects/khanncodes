const createQueue = require('./createQueue');
const logger = require('../logger');
const jobService = require('../services/jobService');
const { JobCancelledError } = require('./errors');

class QueueManager {
  constructor() {
    this.jobDefinitions = new Map();
    this.queues = new Map();
    this.activeProcessors = new Set();
  }

  registerDefinitions(definitions = []) {
    definitions.forEach((definition) => this.registerDefinition(definition));
  }

  registerDefinition(definition) {
    if (!definition || !definition.type) {
      throw new Error('Job definition must include a type');
    }

    if (this.jobDefinitions.has(definition.type)) {
      return this.jobDefinitions.get(definition.type);
    }

    const normalized = this._normalizeDefinition(definition);
    this.jobDefinitions.set(definition.type, normalized);
    return normalized;
  }

  listJobTypes() {
    return Array.from(this.jobDefinitions.keys());
  }

  listJobDefinitions() {
    return Array.from(this.jobDefinitions.values());
  }

  getDefinition(type) {
    return this.jobDefinitions.get(type);
  }

  async ensureQueue(definition) {
    if (!definition || !definition.queueName) {
      throw new Error('Queue name is required to ensure queue');
    }

    if (this.queues.has(definition.queueName)) {
      return this.queues.get(definition.queueName);
    }

    const queue = createQueue(definition.queueName, definition.queueOptions || {});
    this.queues.set(definition.queueName, queue);
    return queue;
  }

  async startProcessing() {
    const definitions = this.listJobDefinitions();

    await Promise.all(definitions.map((definition) => this._registerProcessor(definition)));
  }

  async _registerProcessor(definition) {
    const queue = await this.ensureQueue(definition);
    const processorKey = `${queue.name}:${definition.type}`;

    if (this.activeProcessors.has(processorKey)) {
      return;
    }

    queue.process(definition.type, definition.concurrency, this._createProcessor(definition));
    this.activeProcessors.add(processorKey);
  }

  async enqueueJob({ type, userId, payload = {}, metadata, options = {} } = {}) {
    const definition = this.getDefinition(type);

    if (!definition) {
      throw new Error(`Unsupported job type: ${type}`);
    }

    if (!userId) {
      throw new Error('A user id is required to enqueue a job');
    }

    const queue = await this.ensureQueue(definition);

    const mergedJobOptions = {
      ...definition.defaultJobOptions,
      ...(definition.jobOptions || {}),
      ...(options.jobOptions || {})
    };

    if (options.priority !== undefined) {
      mergedJobOptions.priority = options.priority;
    }

    if (options.delay !== undefined) {
      mergedJobOptions.delay = options.delay;
    }

    if (options.attempts !== undefined) {
      mergedJobOptions.attempts = options.attempts;
    }

    const jobRecord = await jobService.createJob({
      userId,
      type: definition.type,
      queue: queue.name,
      operation: definition.operation,
      inputs: payload,
      metadata,
      jobOptions: mergedJobOptions
    });

    const jobData = {
      jobRecordId: jobRecord.id,
      type: definition.type,
      userId,
      metadata: metadata || {},
      ...definition.buildJobData(payload)
    };

    try {
      const bullJob = await queue.add(definition.type, jobData, mergedJobOptions);

      await jobService.markQueued(jobRecord.id, {
        bullJobId: bullJob.id,
        jobOptions: mergedJobOptions
      });

      return jobService.getJobById(jobRecord.id);
    } catch (error) {
      logger.error({ err: error, jobType: definition.type }, 'Failed to enqueue job');
      await jobService.markFailed(jobRecord.id, error);
      throw error;
    }
  }

  async cancelJob(job, { reason } = {}) {
    if (!job || !job.id) {
      throw new Error('A valid job is required to cancel');
    }

    const definition = this.getDefinition(job.type);

    if (!definition) {
      return jobService.markCancelled(job.id, { reason: reason || 'Cancelled' });
    }

    const queue = await this.ensureQueue(definition);

    if (!job.bullJobId) {
      return jobService.markCancelled(job.id, { reason: reason || 'Cancelled before queueing' });
    }

    const bullJob = queue.getJob ? await queue.getJob(job.bullJobId) : undefined;

    if (!bullJob) {
      return jobService.markCancelled(job.id, { reason: reason || 'Cancelled' });
    }

    const state = typeof bullJob.getState === 'function' ? await bullJob.getState() : bullJob.state;

    if (state === 'active') {
      await jobService.requestCancellation(job.id, { reason });
      if (typeof bullJob.update === 'function') {
        await bullJob.update({ ...bullJob.data, cancelRequested: true });
      }
      if (typeof bullJob.discard === 'function') {
        bullJob.discard();
      }
      return jobService.getJobById(job.id);
    }

    if (state === 'completed' || state === 'failed') {
      return jobService.getJobById(job.id);
    }

    if (typeof bullJob.remove === 'function') {
      await bullJob.remove();
    }

    return jobService.markCancelled(job.id, { reason });
  }

  async closeAll() {
    const queues = Array.from(this.queues.values());

    await Promise.all(
      queues.map(async (queue) => {
        if (queue && typeof queue.close === 'function') {
          try {
            await queue.close();
          } catch (error) {
            logger.error({ err: error, queue: queue.name }, 'Error closing Bull queue');
          }
        }
      })
    );

    this.activeProcessors.clear();
    this.queues.clear();
  }

  _normalizeDefinition(definition) {
    const normalized = {
      ...definition,
      queueName: definition.queueName,
      concurrency: definition.concurrency || 1,
      defaultJobOptions: {
        removeOnComplete: true,
        removeOnFail: false,
        ...(definition.defaultJobOptions || {})
      }
    };

    if (typeof normalized.buildJobData !== 'function') {
      normalized.buildJobData = (payload = {}) => ({ payload });
    }

    if (!normalized.operation) {
      const [, operation] = normalized.type.split(':');
      normalized.operation = operation || normalized.type;
    }

    if (typeof normalized.processor !== 'function') {
      throw new Error(`Job definition for ${normalized.type} must include a processor`);
    }

    return normalized;
  }

  _createProcessor(definition) {
    return async (job) => {
      const jobRecordId = job.data?.jobRecordId;

      if (!jobRecordId) {
        throw new Error('Job data is missing jobRecordId');
      }

      const cancellationCache = {
        cancelled: Boolean(job.data?.cancelRequested)
      };

      const checkCancellation = async () => {
        if (cancellationCache.cancelled) {
          throw new JobCancelledError();
        }

        if (await jobService.isCancellationRequested(jobRecordId)) {
          cancellationCache.cancelled = true;
          throw new JobCancelledError();
        }
      };

      const originalProgress = typeof job.progress === 'function' ? job.progress.bind(job) : undefined;

      job.progress = async (payload) => {
        await checkCancellation();
        const progressPayload = payload || {};
        await jobService.recordProgress(jobRecordId, progressPayload);
        if (originalProgress) {
          return originalProgress(progressPayload);
        }
        return undefined;
      };

      await checkCancellation();

      const attemptsMade = typeof job.attemptsMade === 'number' ? job.attemptsMade + 1 : 1;

      await jobService.markActive(jobRecordId, {
        bullJobId: job.id,
        attemptsMade,
        queue: job.queue?.name || definition.queueName
      });

      try {
        const result = await definition.processor(job);
        await checkCancellation();
        await jobService.markCompleted(jobRecordId, result);
        return result;
      } catch (error) {
        if (error instanceof JobCancelledError) {
          await jobService.markCancelled(jobRecordId, { reason: error.message });
          if (typeof job.discard === 'function') {
            job.discard();
          }
        } else {
          await jobService.markFailed(jobRecordId, error);
        }
        throw error;
      }
    };
  }
}

module.exports = new QueueManager();
