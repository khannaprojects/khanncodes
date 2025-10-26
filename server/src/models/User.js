const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const config = require('../config');

const RefreshTokenSchema = new mongoose.Schema(
  {
    tokenHash: {
      type: String,
      required: true
    },
    family: {
      type: String,
      required: true
    },
    expiresAt: {
      type: Date,
      required: true
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    _id: false
  }
);

const PasswordResetSchema = new mongoose.Schema(
  {
    token: {
      type: String
    },
    expiresAt: {
      type: Date
    }
  },
  {
    _id: false
  }
);

const UserSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      required: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    roles: {
      type: [String],
      default: ['user']
    },
    refreshTokens: {
      type: [RefreshTokenSchema],
      default: []
    },
    accountVerified: {
      type: Boolean,
      default: false
    },
    passwordReset: {
      type: PasswordResetSchema,
      default: {}
    }
  },
  {
    timestamps: true
  }
);

UserSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) {
    return next();
  }

  try {
    this.password = await bcrypt.hash(this.password, config.auth.bcryptSaltRounds);
    return next();
  } catch (error) {
    return next(error);
  }
});

UserSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

const transform = (doc, ret) => {
  const transformed = { ...ret };

  transformed.id = doc._id.toString();

  delete transformed._id;
  delete transformed.__v;
  delete transformed.password;
  delete transformed.refreshTokens;

  if (transformed.passwordReset) {
    delete transformed.passwordReset;
  }

  return transformed;
};

UserSchema.set('toJSON', {
  versionKey: false,
  transform
});

UserSchema.set('toObject', {
  versionKey: false,
  transform
});

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);
