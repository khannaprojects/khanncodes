const mongoose = require('mongoose');

const {
  Schema,
  Types: { ObjectId }
} = mongoose;

const JOB_STATUSES = {
  PENDING: 'pending',
  QUEUED: 'queued',
  RUNNING: 'running',
  CANCELLING: 'cancelling',
  CANCELLED: 'cancelled',
  COMPLETED: 'completed',
  FAILED: 'failed'
};

const ProgressLogSchema = new Schema(
  {
    at: {
      type: Date,
      default: Date.now
    },
    data: {
      type: Schema.Types.Mixed
    }
  },
  { _id: false }
);

const JobSchema = new Schema(
  {
    user: {
      type: ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    type: {
      type: String,
      required: true,
      index: true
    },
    operation: {
      type: String,
      required: true
    },
    queue: {
      type: String,
      required: true
    },
    status: {
      type: String,
      enum: Object.values(JOB_STATUSES),
      default: JOB_STATUSES.PENDING,
      index: true
    },
    inputs: {
      type: Schema.Types.Mixed
    },
    output: {
      type: Schema.Types.Mixed
    },
    metadata: {
      type: Schema.Types.Mixed
    },
    error: {
      type: Schema.Types.Mixed
    },
    progress: {
      type: Schema.Types.Mixed,
      default: {}
    },
    progressLog: {
      type: [ProgressLogSchema],
      default: []
    },
    jobOptions: {
      type: Schema.Types.Mixed,
      default: {}
    },
    bullJobId: {
      type: String,
      index: true
    },
    attemptsMade: {
      type: Number,
      default: 0
    },
    maxAttempts: {
      type: Number,
      default: 1
    },
    queuedAt: Date,
    startedAt: Date,
    completedAt: Date,
    failedAt: Date,
    cancelledAt: Date,
    cancelRequestedAt: Date,
    lastHeartbeatAt: Date
  },
  {
    timestamps: true
  }
);

JobSchema.index({ user: 1, createdAt: -1 });
JobSchema.index({ queue: 1, status: 1 });

JobSchema.set('toJSON', {
  getters: true,
  transform(doc, ret) {
    if (ret._id) {
      ret.id = ret._id.toString();
      delete ret._id;
    }
    if (ret.user && typeof ret.user === 'object' && ret.user !== null && typeof ret.user.toString === 'function') {
      ret.user = ret.user.toString();
    }
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.models.Job || mongoose.model('Job', JobSchema);
module.exports.JOB_STATUSES = JOB_STATUSES;
