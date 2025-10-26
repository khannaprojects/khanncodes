const logger = require('../logger');

const sendPasswordResetEmail = async ({ email, token }) => {
  logger.info({ email, token }, 'Password reset email stub triggered');
};

module.exports = {
  sendPasswordResetEmail
};
