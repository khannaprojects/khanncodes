class PdfServiceError extends Error {
  constructor(message, { cause, details, code } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.cause = cause;
    this.details = details;
    this.code = code;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

class MissingDependencyError extends PdfServiceError {
  constructor(message, options = {}) {
    super(message || 'A required dependency is not available', { ...options, code: options.code || 'MISSING_DEPENDENCY' });
  }
}

class InvalidInputError extends PdfServiceError {
  constructor(message, options = {}) {
    super(message || 'Invalid PDF input provided', { ...options, code: options.code || 'INVALID_INPUT' });
  }
}

class PasswordRequiredError extends PdfServiceError {
  constructor(message, options = {}) {
    super(message || 'A password is required to complete this operation', {
      ...options,
      code: options.code || 'PASSWORD_REQUIRED'
    });
  }
}

class ConversionError extends PdfServiceError {
  constructor(message, options = {}) {
    super(message || 'Failed to convert document', { ...options, code: options.code || 'CONVERSION_FAILED' });
  }
}

class OperationError extends PdfServiceError {
  constructor(message, options = {}) {
    super(message || 'An error occurred while processing the PDF', { ...options, code: options.code || 'PDF_OPERATION_FAILED' });
  }
}

class UnsupportedFormatError extends PdfServiceError {
  constructor(message, options = {}) {
    super(message || 'The requested file format is not supported', { ...options, code: options.code || 'UNSUPPORTED_FORMAT' });
  }
}

module.exports = {
  PdfServiceError,
  MissingDependencyError,
  InvalidInputError,
  PasswordRequiredError,
  ConversionError,
  OperationError,
  UnsupportedFormatError
};
