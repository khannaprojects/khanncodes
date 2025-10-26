const mongoose = require('mongoose');
const config = require('../config');
const logger = require('../logger');

let connected = false;

const connectMongo = async () => {
  if (connected) {
    return mongoose.connection;
  }

  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(config.mongo.uri, {
      serverSelectionTimeoutMS: 5000
    });
    connected = true;
    logger.info('✅ Connected to MongoDB');
  } catch (error) {
    logger.error({ err: error }, 'Failed to connect to MongoDB');
    throw error;
  }

  mongoose.connection.on('connected', () => {
    if (!connected) {
      logger.info('MongoDB connection established');
    }
    connected = true;
  });

  mongoose.connection.on('disconnected', () => {
    connected = false;
    logger.warn('MongoDB connection lost');
  });

  mongoose.connection.on('error', (error) => {
    logger.error({ err: error }, 'MongoDB connection error');
  });

  return mongoose.connection;
};

const disconnectMongo = async () => {
  if (!connected) {
    return;
  }

  await mongoose.connection.close();
  connected = false;
  logger.info('🛑 Disconnected from MongoDB');
};

module.exports = {
  connectMongo,
  disconnectMongo
};
