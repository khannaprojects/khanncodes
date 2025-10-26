const queueManager = require('../jobs/queueManager');
const { ensureRegistered } = require('../jobs/jobRegistry');

let started = false;

const startWorkers = async () => {
  ensureRegistered();

  if (started) {
    return;
  }

  await queueManager.startProcessing();
  started = true;
};

const stopWorkers = async () => {
  if (!started) {
    return;
  }

  await queueManager.closeAll();
  started = false;
};

module.exports = {
  startWorkers,
  stopWorkers
};
