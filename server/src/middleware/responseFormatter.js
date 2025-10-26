const { buildSuccessResponse, buildErrorResponse } = require('../utils/apiResponse');

const responseFormatter = (req, res, next) => {
  res.success = (data = null, message = 'Success', statusCode = 200, meta = null) =>
    res.status(statusCode).json(buildSuccessResponse({ data, message, meta }));

  res.fail = (message = 'Request failed', statusCode = 400, errors = null) =>
    res.status(statusCode).json(buildErrorResponse({ message, errors, statusCode }));

  next();
};

module.exports = responseFormatter;
