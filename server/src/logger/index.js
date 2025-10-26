const pino = require('pino');
const config = require('../config');

const resolveTransport = () => {
  if (config.isProduction) {
    return undefined;
  }

  try {
    require.resolve('pino-pretty');
    return {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard'
      }
    };
  } catch (error) {
    console.warn('pino-pretty not found, falling back to JSON logs');
    return undefined;
  }
};

const logger = pino({
  level: config.logLevel,
  transport: resolveTransport()
});

module.exports = logger;
