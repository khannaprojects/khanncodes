const { z } = require('zod');

const isSchema = (candidate) => candidate && typeof candidate.parseAsync === 'function';

const validateResource = (schemas = {}) => async (req, res, next) => {
  try {
    const validated = {};

    if (schemas.body && isSchema(schemas.body)) {
      req.body = await schemas.body.parseAsync(req.body);
      validated.body = req.body;
    }

    if (schemas.query && isSchema(schemas.query)) {
      req.query = await schemas.query.parseAsync(req.query);
      validated.query = req.query;
    }

    if (schemas.params && isSchema(schemas.params)) {
      req.params = await schemas.params.parseAsync(req.params);
      validated.params = req.params;
    }

    if (schemas.headers && isSchema(schemas.headers)) {
      req.headers = await schemas.headers.parseAsync(req.headers);
      validated.headers = req.headers;
    }

    if (Object.keys(validated).length > 0) {
      req.validated = validated;
    }

    return next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.fail('Validation failed', 422, error.flatten());
    }

    return next(error);
  }
};

module.exports = validateResource;
