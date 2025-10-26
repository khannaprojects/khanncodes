const queueManager = require('./queueManager');
const { jobDefinitions } = require('./jobDefinitions');

let initialized = false;

const ensureRegistered = () => {
  if (initialized) {
    return;
  }

  queueManager.registerDefinitions(jobDefinitions);
  initialized = true;
};

const getJobDefinition = (type) => {
  ensureRegistered();
  return queueManager.getDefinition(type);
};

const listJobDefinitions = () => {
  ensureRegistered();
  return queueManager.listJobDefinitions();
};

const listJobTypes = () => {
  ensureRegistered();
  return queueManager.listJobTypes();
};

module.exports = {
  ensureRegistered,
  getJobDefinition,
  listJobDefinitions,
  listJobTypes
};
