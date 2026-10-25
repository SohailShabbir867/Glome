import mongoose from 'mongoose';

// In-app notifications. Aimed either at one user, or at a whole role
// (for example every admin gets "low stock" alerts).
const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    role: { type: String, index: true },
    type: { type: String, required: true }, // order, stock, message, exchange, system
    title: { type: String, required: true },
    body: String,
    link: String,
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true },
);

notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

export const Notification = mongoose.model('Notification', notificationSchema);
