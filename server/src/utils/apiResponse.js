const buildSuccessResponse = ({ data = null, message = 'Success', meta = null }) => ({
  success: true,
  message,
  data,
  meta
});

const buildErrorResponse = ({
  message = 'Request failed',
  errors = null,
  statusCode = 500
}) => ({
  success: false,
  message,
  errors,
  statusCode
});

module.exports = {
  buildSuccessResponse,
  buildErrorResponse
};
