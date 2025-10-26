const config = require('./config');
const logger = require('./logger');
const app = require('./app');
const { connectMongo, disconnectMongo } = require('./lib/mongo');
const { connectRedis, disconnectRedis } = require('./lib/redis');
const { startWorkers, stopWorkers } = require('./workers');

let server;
let shuttingDown = false;

const start = async (options = {}) => {
  const { waitForConnections = false } = options;

  server = await new Promise((resolve, reject) => {
    const srv = app
      .listen(config.port, config.host, () => {
        logger.info(`🚀 Server listening on http://${config.host}:${config.port}`);
        resolve(srv);
      })
      .on('error', (error) => {
        reject(error);
      });
  });

  const runConnector = (connector, label) =>
    connector().catch((error) => {
      logger.error({ err: error }, `${label} connection failed`);
      if (waitForConnections) {
        throw error;
      }
    });

  const connectionTasks = [
    runConnector(connectMongo, 'MongoDB'),
    runConnector(connectRedis, 'Redis')
  ];

  if (waitForConnections) {
    await Promise.all(connectionTasks);
  }

  await startWorkers();

  return server;
};

const shutdown = async (exitCode = 0, options = {}) => {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  const { exitProcess = !config.isTest } = options;

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          logger.info('HTTP server closed');
          resolve();
        });
      });
    }

    await stopWorkers();
    await disconnectMongo();
    await disconnectRedis();
  } catch (error) {
    logger.error({ err: error }, 'Error during graceful shutdown');
    exitCode = exitCode || 1;
  } finally {
    server = undefined;

    if (config.isTest || !exitProcess) {
      shuttingDown = false;
    }

    if (exitProcess && !config.isTest) {
      process.exit(exitCode);
    }
  }
};

const handleFatalError = (error) => {
  logger.fatal({ err: error }, 'Fatal error encountered');
  shutdown(1);
};

process.on('uncaughtException', handleFatalError);
process.on('unhandledRejection', (reason) => {
  handleFatalError(reason instanceof Error ? reason : new Error(String(reason)));
});

['SIGTERM', 'SIGINT', 'SIGQUIT'].forEach((signal) => {
  process.on(signal, () => {
    logger.info(`${signal} received. Shutting down gracefully.`);
    shutdown(0);
  });
});

if (!config.isTest) {
  process.once('SIGUSR2', () => {
    shutdown(0, { exitProcess: false })
      .then(() => {
        process.kill(process.pid, 'SIGUSR2');
      })
      .catch((error) => {
        logger.error({ err: error }, 'Error handling SIGUSR2 restart');
        process.kill(process.pid, 'SIGUSR2');
      });
  });
}

if (require.main === module) {
  start({ waitForConnections: config.isProduction }).catch((error) => {
    logger.error({ err: error }, 'Failed to start server');
    shutdown(1);
  });
}

module.exports = {
  start,
  shutdown,
  app
};
