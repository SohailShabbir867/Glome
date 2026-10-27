import mongoose from 'mongoose';
import crypto from 'node:crypto';

const subscriberSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    status: { type: String, enum: ['pending', 'subscribed', 'unsubscribed'], default: 'pending' },
    source: { type: String, default: 'website' },
    confirmToken: { type: String },
    confirmedAt: Date,
    // Carried in the unsubscribe link of every marketing email.
    unsubscribeToken: { type: String, default: () => crypto.randomBytes(16).toString('hex') },
    unsubscribedAt: Date,
  },
  { timestamps: true },
);

export const Subscriber = mongoose.model('Subscriber', subscriberSchema);
