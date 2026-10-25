import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

export const connectDB = async () => {
  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(env.MONGO_URI);
  } catch (err) {
    if (err.name === 'MongoServerError' && err.code === 18 && env.MONGO_URI.includes('@')) {
      const unauthUri = env.MONGO_URI.replace(/mongodb:\/\/[^@]+@/, 'mongodb://').replace(/[?&]authSource=[^&]+/, '');
      logger.warn(`[db] Authentication failed on ${env.MONGO_URI}. Retrying with local unauthenticated connection: ${unauthUri}`);
      await mongoose.connect(unauthUri);
    } else {
      throw err;
    }
  }
  logger.info(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
};

export const disconnectDB = async () => {
  await mongoose.disconnect();
  logger.info('MongoDB disconnected');
};
