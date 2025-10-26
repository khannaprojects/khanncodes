jest.mock('bull', () => {
  const mockQueues = [];

  class FakeBullJob {
    constructor(id, name, data, opts, queue) {
      this.id = id;
      this.name = name;
      this.data = { ...data };
      this.opts = opts || {};
      this.queue = { name: queue.name };
      this._queue = queue;
      this.progressUpdates = [];
      this.state = 'waiting';
      this.attemptsMade = 0;
    }

    async progress(update) {
      this.progressUpdates.push(update);
      return update;
    }

    async update(data) {
      this.data = { ...this.data, ...data };
      return this.data;
    }

    async remove() {
      this.state = 'removed';
      this._queue.jobs.delete(this.id);
    }

    async getState() {
      return this.state;
    }

    async discard() {
      this.discarded = true;
    }
  }

  class MockQueue {
    constructor(name) {
      this.name = name;
      this.handlers = new Map();
      this.jobs = new Map();
    }

    process(nameOrConcurrency, concurrencyOrHandler, maybeHandler) {
      let jobName;
      let handler;

      if (typeof nameOrConcurrency === 'string') {
        jobName = nameOrConcurrency;
        if (typeof concurrencyOrHandler === 'function') {
          handler = concurrencyOrHandler;
        } else {
          handler = maybeHandler;
        }
      } else {
        jobName = '__default__';
        handler = concurrencyOrHandler;
      }

      this.handlers.set(jobName, handler);
      return Promise.resolve();
    }

    async add(name, data, opts) {
      const id = `${name}-${MockQueue.nextId++}`;
      const job = new FakeBullJob(id, name, data, opts, this);
      this.jobs.set(id, job);
      return job;
    }

    async getJob(id) {
      return this.jobs.get(id) || null;
    }

    async close() {
      this.jobs.clear();
    }

    async runJob(jobName, jobId) {
      const handler = this.handlers.get(jobName) || this.handlers.get('__default__');

      if (!handler) {
        throw new Error(`No handler registered for job ${jobName}`);
      }

      const job = jobId ? this.jobs.get(jobId) : Array.from(this.jobs.values())[0];

      if (!job) {
        throw new Error('Job not found');
      }

      job.state = 'active';

      try {
        const result = await handler(job);
        job.state = 'completed';
        return result;
      } catch (error) {
        job.state = 'failed';
        throw error;
      }
    }
  }

  MockQueue.nextId = 1;

  const BullMock = jest.fn((name) => {
    const queue = new MockQueue(name);
    mockQueues.push(queue);
    return queue;
  });

  BullMock.__queues = mockQueues;
  BullMock.MockQueue = MockQueue;
  BullMock.FakeBullJob = FakeBullJob;

  return BullMock;
});

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const config = require('../src/config');
const User = require('../src/models/User');
const { generateAccessToken } = require('../src/services/authService');
const jobService = require('../src/services/jobService');
const pdfService = require('../src/services/pdf/pdfService');
const aiService = require('../src/services/aiService');
const { startWorkers, stopWorkers } = require('../src/workers');
const JobModel = require('../src/models/Job');

const Bull = require('bull');

describe('Jobs and queues integration', () => {
  let mongoServer;
  let user;
  let accessToken;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await startWorkers();
  });

  afterAll(async () => {
    await stopWorkers();
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await mongoose.connection.db.dropDatabase();
    Bull.__queues.length = 0;
    Bull.MockQueue.nextId = 1;
    await stopWorkers();
    await startWorkers();

    user = await User.create({
      email: `user-${Date.now()}@example.com`,
      password: 'Password123!',
      name: 'Queue Tester'
    });

    accessToken = generateAccessToken(user);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('enqueues and processes a PDF merge job updating status transitions', async () => {
    const mergeSpy = jest.spyOn(pdfService, 'merge').mockImplementation(async ({ job }) => {
      await job.progress({ percent: 50, stage: 'combining' });
      return { fileId: 'merged-123.pdf' };
    });

    const response = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        type: 'pdf:merge',
        payload: {
          inputRefs: [{ id: 'a' }, { id: 'b' }]
        }
      });

    expect(response.status).toBe(202);
    expect(response.body.success).toBe(true);

    const jobId = response.body.data.job.id;
    let storedJob = await JobModel.findById(jobId);
    expect(storedJob.status).toBe(jobService.JOB_STATUSES.QUEUED);

    const pdfQueue = Bull.__queues.find((queue) => queue.name === config.pdfTools.queue.name);
    expect(pdfQueue).toBeDefined();

    await pdfQueue.runJob('pdf:merge', storedJob.bullJobId);

    storedJob = await JobModel.findById(jobId);
    expect(storedJob.status).toBe(jobService.JOB_STATUSES.COMPLETED);
    expect(storedJob.output).toEqual({ fileId: 'merged-123.pdf' });
    expect(storedJob.attemptsMade).toBe(1);
    expect(mergeSpy).toHaveBeenCalledTimes(1);
  });

  it('streams job updates over SSE', async () => {
    const summarizeSpy = jest.spyOn(aiService, 'summarize').mockResolvedValue({ summary: 'short', totalSentences: 3, usedSentences: 1 });

    const createResponse = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        type: 'ai:summarize',
        payload: {
          text: 'Sentence one. Sentence two. Sentence three.'
        }
      });

    expect(createResponse.status).toBe(202);
    const jobId = createResponse.body.data.job.id;

    const events = [];
    let resolveReady;
    const readyPromise = new Promise((resolve) => {
      resolveReady = resolve;
    });

    const streamPromise = new Promise((resolve, reject) => {
      request(app)
        .get(`/api/jobs/${jobId}/events`)
        .set('Authorization', `Bearer ${accessToken}`)
        .buffer(false)
        .parse((res) => {
          res.on('data', (chunk) => {
            const text = chunk.toString('utf-8');
            text
              .split('\n\n')
              .filter(Boolean)
              .forEach((entry) => {
                if (!entry.startsWith('data:')) {
                  return;
                }

                const payload = JSON.parse(entry.replace(/^data:\s*/, ''));
                events.push(payload);

                if (events.length === 1) {
                  resolveReady();
                }

                if (events.length >= 3) {
                  res.destroy();
                  resolve();
                }
              });
          });

          res.on('error', (error) => reject(error));
          res.on('close', () => resolve());
          res.on('end', () => resolve());
        })
        .end((err) => {
          if (err && err.code !== 'ECONNRESET') {
            reject(err);
          }
        });
    });

    await readyPromise;

    await jobService.recordProgress(jobId, { percent: 25, note: 'Started summarization' });
    await jobService.markCompleted(jobId, { summary: 'short' });

    await streamPromise;

    expect(events[0]).toEqual(
      expect.objectContaining({
        type: 'snapshot',
        job: expect.objectContaining({ id: jobId })
      })
    );
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'progress', progress: expect.objectContaining({ percent: 25 }) }),
        expect.objectContaining({ type: 'status', job: expect.objectContaining({ status: jobService.JOB_STATUSES.COMPLETED }) })
      ])
    );
    expect(summarizeSpy).not.toHaveBeenCalled();
  });

  it('requests cancellation for active jobs and updates status', async () => {
    let releaseMerge;
    const mergePromise = new Promise((resolve) => {
      releaseMerge = resolve;
    });

    jest.spyOn(pdfService, 'merge').mockImplementation(async ({ job }) => {
      await job.progress({ stage: 'starting' });
      await mergePromise;
      return { fileId: 'merged-after-cancel.pdf' };
    });

    const createResponse = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        type: 'pdf:merge',
        payload: {
          inputRefs: [{ id: 'x' }, { id: 'y' }]
        }
      });

    expect(createResponse.status).toBe(202);
    const jobId = createResponse.body.data.job.id;
    let jobDoc = await JobModel.findById(jobId);

    const pdfQueue = Bull.__queues.find((queue) => queue.name === config.pdfTools.queue.name);
    const runPromise = pdfQueue.runJob('pdf:merge', jobDoc.bullJobId);

    await new Promise((resolve) => setTimeout(resolve, 10));

    const cancelResponse = await request(app)
      .delete(`/api/jobs/${jobId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send();

    expect(cancelResponse.status).toBe(200);
    expect(cancelResponse.body.data.job.status).toBe(jobService.JOB_STATUSES.CANCELLING);

    jobDoc = await JobModel.findById(jobId);
    expect(jobDoc.status).toBe(jobService.JOB_STATUSES.CANCELLING);
    const bullJob = await pdfQueue.getJob(jobDoc.bullJobId);
    expect(bullJob.data.cancelRequested).toBe(true);

    releaseMerge();

    await expect(runPromise).rejects.toThrow('Job cancelled');

    jobDoc = await JobModel.findById(jobId);
    expect(jobDoc.status).toBe(jobService.JOB_STATUSES.CANCELLED);
    expect(jobDoc.metadata.cancellation).toEqual(
      expect.objectContaining({ reason: 'Cancellation requested by user' })
    );
  });
});
