const { EventEmitter } = require('events');

const jobEvents = new EventEmitter();
jobEvents.setMaxListeners(0);

const toKey = (jobId) => {
  if (!jobId) {
    return undefined;
  }

  return jobId.toString();
};

const emitJobEvent = (jobId, payload) => {
  const key = toKey(jobId);

  if (!key) {
    return;
  }

  jobEvents.emit(key, payload);
};

const subscribeToJob = (jobId, listener) => {
  const key = toKey(jobId);

  if (!key || typeof listener !== 'function') {
    return () => {};
  }

  jobEvents.on(key, listener);

  return () => {
    jobEvents.off(key, listener);
  };
};

module.exports = {
  jobEvents,
  emitJobEvent,
  subscribeToJob
};
