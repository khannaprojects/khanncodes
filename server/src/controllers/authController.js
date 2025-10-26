const crypto = require('crypto');

const config = require('../config');
const User = require('../models/User');
const logger = require('../logger');
const {
  generateAccessToken,
  generateRefreshToken,
  createRefreshTokenHash,
  sanitizeUser,
  isRefreshTokenExpired
} = require('../services/authService');
const { sendPasswordResetEmail } = require('../services/emailService');

const buildCookieOptions = (overrides = {}) => {
  const baseOptions = {
    httpOnly: true,
    secure: config.auth.refreshToken.cookieSecure ?? config.isProduction,
    sameSite: config.auth.refreshToken.cookieSameSite,
    maxAge: config.auth.refreshToken.ttlMs,
    path: config.auth.refreshToken.cookiePath
  };

  if (config.auth.refreshToken.cookieDomain) {
    baseOptions.domain = config.auth.refreshToken.cookieDomain;
  }

  const finalOptions = {
    ...baseOptions,
    ...overrides
  };

  if (finalOptions.sameSite === 'none' && finalOptions.secure !== true) {
    finalOptions.secure = true;
  }

  return finalOptions;
};

const setRefreshTokenCookie = (res, token) => {
  res.cookie(config.auth.refreshToken.cookieName, token, buildCookieOptions());
};

const clearRefreshTokenCookie = (res) => {
  res.cookie(
    config.auth.refreshToken.cookieName,
    '',
    buildCookieOptions({
      maxAge: 0,
      expires: new Date(0)
    })
  );
};

const normalizeEmail = (email = '') => email.trim().toLowerCase();

const registerRefreshToken = async (user, metadata, options = {}) => {
  const { replaceFamily = true, previousTokenHash, reset = false } = options;

  if (reset) {
    user.refreshTokens = [];
  } else if (replaceFamily && metadata.family) {
    user.refreshTokens = user.refreshTokens.filter((tokenDoc) => tokenDoc.family !== metadata.family);
  }

  if (previousTokenHash) {
    user.refreshTokens = user.refreshTokens.filter((tokenDoc) => tokenDoc.tokenHash !== previousTokenHash);
  }

  user.refreshTokens.push(metadata);
  await user.save();
};

const signup = async (req, res, next) => {
  try {
    const { email, password, name } = req.body;
    const normalizedEmail = normalizeEmail(email);

    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.fail('Email is already registered', 409);
    }

    const user = new User({
      email: normalizedEmail,
      password,
      name
    });

    const { token: refreshToken, metadata } = generateRefreshToken();
    await registerRefreshToken(user, metadata, { reset: true });

    const accessToken = generateAccessToken(user);
    setRefreshTokenCookie(res, refreshToken);

    return res.success({ user: sanitizeUser(user), accessToken }, 'Signup successful', 201);
  } catch (error) {
    return next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = normalizeEmail(email);

    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return res.fail('Invalid credentials', 401);
    }

    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      return res.fail('Invalid credentials', 401);
    }

    const { token: refreshToken, metadata } = generateRefreshToken();
    await registerRefreshToken(user, metadata, { reset: true });

    const accessToken = generateAccessToken(user);
    setRefreshTokenCookie(res, refreshToken);

    return res.success({ user: sanitizeUser(user), accessToken }, 'Login successful');
  } catch (error) {
    return next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.[config.auth.refreshToken.cookieName];

    clearRefreshTokenCookie(res);

    if (refreshToken) {
      const tokenHash = createRefreshTokenHash(refreshToken);
      await User.updateOne(
        { 'refreshTokens.tokenHash': tokenHash },
        {
          $pull: {
            refreshTokens: {
              tokenHash
            }
          }
        }
      );
    }

    return res.success(null, 'Logged out successfully');
  } catch (error) {
    return next(error);
  }
};

const refresh = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.[config.auth.refreshToken.cookieName];

    if (!refreshToken) {
      clearRefreshTokenCookie(res);
      return res.fail('Refresh token missing', 401);
    }

    const tokenHash = createRefreshTokenHash(refreshToken);
    const user = await User.findOne({ 'refreshTokens.tokenHash': tokenHash });

    if (!user) {
      clearRefreshTokenCookie(res);
      return res.fail('Invalid refresh token', 401);
    }

    const storedToken = user.refreshTokens.find((tokenDoc) => tokenDoc.tokenHash === tokenHash);

    if (!storedToken || isRefreshTokenExpired(storedToken)) {
      user.refreshTokens = user.refreshTokens.filter((tokenDoc) => tokenDoc.tokenHash !== tokenHash);
      await user.save();
      clearRefreshTokenCookie(res);
      return res.fail('Refresh token expired', 401);
    }

    const { token: newRefreshToken, metadata } = generateRefreshToken({ family: storedToken.family });
    await registerRefreshToken(user, metadata, { previousTokenHash: tokenHash, replaceFamily: false });

    const accessToken = generateAccessToken(user);

    setRefreshTokenCookie(res, newRefreshToken);

    return res.success({ user: sanitizeUser(user), accessToken }, 'Token refreshed');
  } catch (error) {
    clearRefreshTokenCookie(res);
    return next(error);
  }
};

const requestPasswordReset = async (req, res, next) => {
  try {
    const { email } = req.body;
    const normalizedEmail = normalizeEmail(email);

    const user = await User.findOne({ email: normalizedEmail });

    if (user) {
      const token = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + config.auth.passwordReset.tokenTtlMs);

      user.passwordReset = {
        token,
        expiresAt
      };

      await user.save();

      await sendPasswordResetEmail({ email: user.email, token });
      logger.info({ email: user.email }, 'Password reset requested');
    }

    return res.success(
      null,
      'If an account with that email exists, a password reset link has been sent.'
    );
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  signup,
  login,
  logout,
  refresh,
  requestPasswordReset,
  setRefreshTokenCookie,
  clearRefreshTokenCookie
};
