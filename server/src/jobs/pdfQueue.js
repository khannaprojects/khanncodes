const createQueue = require('./createQueue');
const config = require('../config');

let queue;

const getPdfQueue = () => {
  if (!queue) {
    queue = createQueue(config.pdfTools.queue.name, {
      defaultJobOptions: {
        removeOnComplete: true,
        removeOnFail: false
      }
    });
  }

  return queue;
};

module.exports = getPdfQueue;
