const logger = require('../logger');
const { buildErrorResponse } = require('../utils/apiResponse');

const errorHandler = (err, req, res, next) => {
  const statusCode = err.status || err.statusCode || 500;
  const message = statusCode >= 500 ? 'Internal Server Error' : err.message || 'Request failed';

  logger.error(
    {
      err,
      path: req.originalUrl,
      method: req.method,
      statusCode
    },
    'Unhandled error'
  );

  if (res.headersSent) {
    return next(err);
  }

  if (typeof res.fail === 'function') {
    return res.fail(message, statusCode, err.errors || null);
  }

  return res.status(statusCode).json(
    buildErrorResponse({
      message,
      errors: err.errors || null,
      statusCode
    })
  );
};

module.exports = errorHandler;
