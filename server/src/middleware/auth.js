const jwt = require('jsonwebtoken');

const config = require('../config');
const User = require('../models/User');
const { sanitizeUser } = require('../services/authService');

const authenticate = async (req, res, next) => {
  try {
    const authorization = req.headers.authorization || '';

    if (!authorization.startsWith('Bearer ')) {
      return res.fail('Authentication required', 401);
    }

    const token = authorization.replace('Bearer ', '').trim();

    if (!token) {
      return res.fail('Authentication required', 401);
    }

    const payload = jwt.verify(token, config.auth.jwt.accessSecret);
    const user = await User.findById(payload.sub);

    if (!user) {
      return res.fail('Authentication required', 401);
    }

    req.user = sanitizeUser(user);
    req.auth = payload;

    return next();
  } catch (error) {
    if (error && (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError')) {
      return res.fail('Access token invalid or expired', 401);
    }

    return next(error);
  }
};

const authorizeRoles = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.fail('Authentication required', 401);
  }

  if (roles.length === 0) {
    return next();
  }

  const hasRole = roles.some((role) => Array.isArray(req.user.roles) && req.user.roles.includes(role));

  if (!hasRole) {
    return res.fail('Forbidden', 403);
  }

  return next();
};

module.exports = {
  authenticate,
  authorizeRoles
};
