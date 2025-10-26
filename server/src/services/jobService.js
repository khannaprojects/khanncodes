const mongoose = require('mongoose');

const config = require('../config');
const JobModel = require('../models/Job');
const { JOB_STATUSES } = JobModel;
const { emitJobEvent } = require('../lib/jobEvents');

const PROGRESS_LOG_LIMIT = 50;

const toObjectId = (value) => {
  if (value instanceof mongoose.Types.ObjectId) {
    return value;
  }

  if (typeof value === 'string' && mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }

  return undefined;
};

const isAdminUser = (user) => Array.isArray(user?.roles) && user.roles.includes('admin');

const sanitizeJob = (job) => {
  if (!job) {
    return null;
  }

  if (typeof job.toJSON === 'function') {
    return job.toJSON();
  }

  const clone = { ...job };

  if (clone._id && !clone.id) {
    clone.id = clone._id.toString();
    delete clone._id;
  }

  if (clone.user && typeof clone.user === 'object' && typeof clone.user.toString === 'function') {
    clone.user = clone.user.toString();
  }

  delete clone.__v;
  return clone;
};

const emitJob = (job, type = 'status', extra = {}) => {
  if (!job) {
    return null;
  }

  const payload = sanitizeJob(job);
  emitJobEvent(payload.id, {
    type,
    job: payload,
    ...extra
  });

  return payload;
};

const formatError = (error) => {
  if (!error) {
    return undefined;
  }

  if (error instanceof Error) {
    const payload = {
      message: error.message,
      name: error.name
    };

    if (error.code) {
      payload.code = error.code;
    }

    if (!config.isProduction && error.stack) {
      payload.stack = error.stack;
    }

    return payload;
  }

  if (typeof error === 'string') {
    return { message: error };
  }

  return error;
};

const createJob = async ({ userId, type, queue, operation, inputs, metadata, jobOptions } = {}) => {
  const userObjectId = toObjectId(userId);

  if (!userObjectId) {
    throw new Error('A valid user id is required to create a job');
  }

  const now = new Date();

  const job = await JobModel.create({
    user: userObjectId,
    type,
    queue,
    operation,
    inputs: inputs || {},
    metadata: metadata || {},
    status: JOB_STATUSES.PENDING,
    jobOptions: jobOptions || {},
    maxAttempts: (jobOptions && jobOptions.attempts) || 1,
    lastHeartbeatAt: now
  });

  emitJob(job, 'created');

  return sanitizeJob(job);
};

const markQueued = async (jobId, { bullJobId, jobOptions } = {}) => {
  const now = new Date();

  const update = {
    status: JOB_STATUSES.QUEUED,
    bullJobId,
    queuedAt: now,
    lastHeartbeatAt: now
  };

  if (jobOptions) {
    update.jobOptions = jobOptions;
    if (jobOptions.attempts) {
      update.maxAttempts = jobOptions.attempts;
    }
  }

  const job = await JobModel.findByIdAndUpdate(jobId, update, { new: true });

  return emitJob(job, 'status');
};

const markActive = async (jobId, { bullJobId, attemptsMade, queue } = {}) => {
  const now = new Date();
  const update = {
    status: JOB_STATUSES.RUNNING,
    startedAt: now,
    lastHeartbeatAt: now
  };

  if (bullJobId) {
    update.bullJobId = bullJobId;
  }

  if (typeof attemptsMade === 'number') {
    update.attemptsMade = attemptsMade;
  }

  if (queue) {
    update.queue = queue;
  }

  const job = await JobModel.findByIdAndUpdate(jobId, update, { new: true });
  return emitJob(job, 'status');
};

const recordProgress = async (jobId, progress = {}) => {
  const now = new Date();

  const job = await JobModel.findByIdAndUpdate(
    jobId,
    {
      $set: {
        progress,
        lastHeartbeatAt: now
      },
      $push: {
        progressLog: {
          $each: [
            {
              at: now,
              data: progress
            }
          ],
          $slice: -PROGRESS_LOG_LIMIT
        }
      }
    },
    { new: true }
  );

  return emitJob(job, 'progress', { progress });
};

const markCompleted = async (jobId, output) => {
  const now = new Date();

  const job = await JobModel.findByIdAndUpdate(
    jobId,
    {
      status: JOB_STATUSES.COMPLETED,
      output,
      completedAt: now,
      lastHeartbeatAt: now,
      progress: {
        status: 'completed',
        completedAt: now
      }
    },
    { new: true }
  );

  return emitJob(job, 'status');
};

const markFailed = async (jobId, error) => {
  const now = new Date();
  const formattedError = formatError(error);

  const job = await JobModel.findByIdAndUpdate(
    jobId,
    {
      status: JOB_STATUSES.FAILED,
      error: formattedError,
      failedAt: now,
      lastHeartbeatAt: now,
      progress: {
        status: 'failed',
        failedAt: now,
        error: formattedError?.message
      }
    },
    { new: true }
  );

  return emitJob(job, 'status');
};

const requestCancellation = async (jobId, { reason } = {}) => {
  const job = await JobModel.findById(jobId);

  if (!job) {
    return null;
  }

  const now = new Date();
  job.status = JOB_STATUSES.CANCELLING;
  job.cancelRequestedAt = now;
  job.lastHeartbeatAt = now;

  if (reason) {
    job.error = {
      ...(job.error || {}),
      message: reason,
      code: 'JOB_CANCELLING'
    };
  }

  job.metadata = {
    ...(job.metadata || {}),
    cancellation: {
      ...(job.metadata?.cancellation || {}),
      requestedAt: now,
      reason: reason || job.metadata?.cancellation?.reason
    }
  };

  await job.save();
  return emitJob(job, 'status');
};

const markCancelled = async (jobId, { reason } = {}) => {
  const job = await JobModel.findById(jobId);

  if (!job) {
    return null;
  }

  const now = new Date();
  job.status = JOB_STATUSES.CANCELLED;
  job.cancelledAt = now;
  job.lastHeartbeatAt = now;
  job.progress = {
    status: 'cancelled',
    cancelledAt: now
  };

  if (reason) {
    job.error = {
      message: reason,
      code: 'JOB_CANCELLED'
    };
  }

  job.metadata = {
    ...(job.metadata || {}),
    cancellation: {
      ...(job.metadata?.cancellation || {}),
      completedAt: now,
      reason: reason || job.metadata?.cancellation?.reason
    }
  };

  await job.save();
  return emitJob(job, 'status');
};

const isCancellationRequested = async (jobId) => {
  const job = await JobModel.findById(jobId).select('status cancelRequestedAt').lean();

  if (!job) {
    return false;
  }

  return (
    job.status === JOB_STATUSES.CANCELLING ||
    job.status === JOB_STATUSES.CANCELLED ||
    Boolean(job.cancelRequestedAt)
  );
};

const getJobById = async (jobId) => {
  if (!mongoose.Types.ObjectId.isValid(jobId)) {
    return null;
  }

  const job = await JobModel.findById(jobId);
  return sanitizeJob(job);
};

const getJobForUser = async (jobId, user, { allowAdmin = true } = {}) => {
  if (!mongoose.Types.ObjectId.isValid(jobId)) {
    return null;
  }

  const query = { _id: jobId };

  if (!(allowAdmin && isAdminUser(user))) {
    query.user = toObjectId(user?.id || user?._id);
  }

  const job = await JobModel.findOne(query);
  return sanitizeJob(job);
};

const listJobs = async ({ userId, status, limit = 50, includeAll = false } = {}) => {
  const query = {};

  if (!includeAll) {
    const objectId = toObjectId(userId);
    if (!objectId) {
      return [];
    }
    query.user = objectId;
  }

  if (status) {
    query.status = status;
  }

  const jobs = await JobModel.find(query)
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(limit, 1), 100));

  return jobs.map(sanitizeJob);
};

module.exports = {
  createJob,
  markQueued,
  markActive,
  recordProgress,
  markCompleted,
  markFailed,
  requestCancellation,
  markCancelled,
  isCancellationRequested,
  getJobById,
  getJobForUser,
  listJobs,
  sanitizeJob,
  JOB_STATUSES
};
