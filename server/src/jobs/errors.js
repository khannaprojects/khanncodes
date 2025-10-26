class JobError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = this.constructor.name;
    if (options.code) {
      this.code = options.code;
    }
  }
}

class JobCancelledError extends JobError {
  constructor(message = 'Job cancelled') {
    super(message, { code: 'JOB_CANCELLED' });
  }
}

class JobOwnershipError extends JobError {
  constructor(message = 'You do not have permission to access this job') {
    super(message, { code: 'JOB_FORBIDDEN' });
  }
}

module.exports = {
  JobError,
  JobCancelledError,
  JobOwnershipError
};
