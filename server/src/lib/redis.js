const { createClient } = require('redis');
const config = require('../config');
const logger = require('../logger');

const redisClient = createClient({ url: config.redis.url });

redisClient.on('ready', () => {
  logger.info('✅ Redis client connected');
});

redisClient.on('error', (error) => {
  logger.error({ err: error }, 'Redis client error');
});

redisClient.on('reconnecting', () => {
  logger.warn('Redis client reconnecting');
});

redisClient.on('end', () => {
  logger.warn('Redis client connection closed');
});

const connectRedis = async () => {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }

  return redisClient;
};

const disconnectRedis = async () => {
  if (redisClient.isOpen) {
    await redisClient.quit();
    logger.info('🛑 Redis client disconnected');
  }
};

module.exports = {
  connectRedis,
  disconnectRedis,
  redisClient
};
