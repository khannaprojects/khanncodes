const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const config = require('../config');

const hashPassword = (password) => bcrypt.hash(password, config.auth.bcryptSaltRounds);

const comparePassword = (candidate, hash) => bcrypt.compare(candidate, hash);

const resolveUserId = (user) => {
  if (!user) {
    return undefined;
  }

  if (typeof user.id === 'string') {
    return user.id;
  }

  if (user._id && typeof user._id.toString === 'function') {
    return user._id.toString();
  }

  return undefined;
};

const generateAccessToken = (user) => {
  const subject = resolveUserId(user);

  if (!subject) {
    throw new Error('Unable to determine user id for token generation');
  }

  const payload = {
    sub: subject,
    email: user.email,
    roles: user.roles,
    accountVerified: Boolean(user.accountVerified)
  };

  return jwt.sign(payload, config.auth.jwt.accessSecret, {
    expiresIn: config.auth.jwt.accessExpiresIn
  });
};

const createRefreshTokenHash = (token) => crypto.createHash('sha256').update(token).digest('hex');

const generateRefreshToken = ({ family } = {}) => {
  const token = crypto.randomBytes(40).toString('hex');
  const tokenFamily = family || crypto.randomUUID();
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + config.auth.refreshToken.ttlMs);

  return {
    token,
    metadata: {
      tokenHash: createRefreshTokenHash(token),
      family: tokenFamily,
      createdAt: issuedAt,
      expiresAt
    }
  };
};

const sanitizeUser = (user) => {
  if (!user) {
    return null;
  }

  if (typeof user.toObject === 'function') {
    return user.toObject();
  }

  const clone = { ...user };

  if (clone._id && !clone.id) {
    clone.id = clone._id.toString();
  }

  delete clone.password;
  delete clone.refreshTokens;
  delete clone.__v;
  delete clone.passwordReset;

  return clone;
};

const isRefreshTokenExpired = (tokenMetadata) => {
  if (!tokenMetadata || !tokenMetadata.expiresAt) {
    return true;
  }

  return new Date(tokenMetadata.expiresAt).getTime() <= Date.now();
};

module.exports = {
  hashPassword,
  comparePassword,
  generateAccessToken,
  generateRefreshToken,
  createRefreshTokenHash,
  sanitizeUser,
  isRefreshTokenExpired
};
