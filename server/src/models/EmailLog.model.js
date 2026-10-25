import mongoose from 'mongoose';

// Every email the system sends (or tries to send) is recorded here.
// Gives the owner an outbox to audit, and a safe fallback when SMTP is not
// configured: the email is stored as "simulated" instead of being lost.
const emailLogSchema = new mongoose.Schema(
  {
    to: { type: String, required: true, index: true },
    subject: { type: String, required: true },
    type: { type: String, required: true, index: true }, // welcome, order_confirmation, campaign...
    status: { type: String, enum: ['sent', 'simulated', 'failed'], required: true },
    error: String,
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

emailLogSchema.index({ createdAt: -1 });
emailLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export const EmailLog = mongoose.model('EmailLog', emailLogSchema);
