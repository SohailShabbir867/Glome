import mongoose from 'mongoose';

// Lightweight storefront events (product views, add to cart, checkout started).
// They power the conversion funnel and "most viewed" in the owner's analytics.
// Old events are deleted automatically after 30 days to keep the database lean.
const eventSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['product_view', 'add_to_cart', 'begin_checkout'], required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    sessionId: { type: String, required: true, maxlength: 64 },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

eventSchema.index({ type: 1, createdAt: -1 });
eventSchema.index({ product: 1, type: 1 });
eventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const Event = mongoose.model('Event', eventSchema);
