const queueManager = require('../jobs/queueManager');
const jobService = require('../services/jobService');
const { subscribeToJob } = require('../lib/jobEvents');
const { ensureRegistered, getJobDefinition, listJobTypes } = require('../jobs/jobRegistry');

ensureRegistered();

const isAdmin = (user) => Array.isArray(user?.roles) && user.roles.includes('admin');

const createJob = async (req, res, next) => {
  try {
    const { type, payload = {}, metadata, options } = req.body;
    const definition = getJobDefinition(type);

    if (!definition) {
      return res.fail('Unsupported job type', 400);
    }

    const job = await queueManager.enqueueJob({
      type,
      userId: req.user.id,
      payload,
      metadata,
      options
    });

    return res.success({ job }, 'Job queued', 202);
  } catch (error) {
    return next(error);
  }
};

const listJobs = async (req, res, next) => {
  try {
    const { status, limit, scope } = req.query;

    if (status && !Object.values(jobService.JOB_STATUSES).includes(status)) {
      return res.fail('Invalid job status filter', 400);
    }

    const parsedLimit = limit ? parseInt(limit, 10) : 50;
    const includeAll = scope === 'all' && isAdmin(req.user);

    const jobs = await jobService.listJobs({
      userId: req.user.id,
      status,
      limit: Number.isNaN(parsedLimit) ? 50 : parsedLimit,
      includeAll
    });

    return res.success({ jobs, jobTypes: listJobTypes() });
  } catch (error) {
    return next(error);
  }
};

const getJobById = async (req, res, next) => {
  try {
    const job = await jobService.getJobForUser(req.params.jobId, req.user, { allowAdmin: true });

    if (!job) {
      return res.fail('Job not found', 404);
    }

    return res.success({ job });
  } catch (error) {
    return next(error);
  }
};

const cancelJob = async (req, res, next) => {
  try {
    const job = await jobService.getJobForUser(req.params.jobId, req.user, { allowAdmin: true });

    if (!job) {
      return res.fail('Job not found', 404);
    }

    if (job.status === jobService.JOB_STATUSES.COMPLETED || job.status === jobService.JOB_STATUSES.FAILED) {
      return res.fail('Job has already finished processing', 409);
    }

    if (job.status === jobService.JOB_STATUSES.CANCELLED) {
      return res.success({ job }, 'Job cancellation already completed');
    }

    if (job.status === jobService.JOB_STATUSES.CANCELLING) {
      return res.success({ job }, 'Job cancellation already in progress');
    }

    const updated = await queueManager.cancelJob(job, { reason: 'Cancellation requested by user' });

    return res.success({ job: updated }, 'Cancellation requested');
  } catch (error) {
    return next(error);
  }
};

const streamJobEvents = async (req, res, next) => {
  try {
    const job = await jobService.getJobForUser(req.params.jobId, req.user, { allowAdmin: true });

    if (!job) {
      return res.fail('Job not found', 404);
    }

    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive'
    });

    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const send = (payload) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    send({ type: 'snapshot', job });

    const unsubscribe = subscribeToJob(job.id, send);
    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 30_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
      res.end();
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createJob,
  listJobs,
  getJobById,
  cancelJob,
  streamJobEvents
};
