import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

export const connectDB = async () => {
  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(env.MONGO_URI);
  } catch (err) {
    const sanitizedUri = env.MONGO_URI.replace(/mongodb(\+srv)?:\/\/[^@]+@/, 'mongodb$1://***:***@');
    logger.error(`[db] MongoDB connection failed on ${sanitizedUri}: ${err.message}`);
    throw err;
  }
  logger.info(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
};

export const disconnectDB = async () => {
  await mongoose.disconnect();
  logger.info('MongoDB disconnected');
};
