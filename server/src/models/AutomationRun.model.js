import mongoose from 'mongoose';

// History of background jobs so the owner can see automations actually run.
const automationRunSchema = new mongoose.Schema(
  {
    job: { type: String, required: true, index: true },
    status: { type: String, enum: ['ok', 'error', 'skipped'], required: true },
    processed: { type: Number, default: 0 },
    detail: String,
    durationMs: Number,
  },
  { timestamps: true },
);

automationRunSchema.index({ createdAt: -1 });
automationRunSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const AutomationRun = mongoose.model('AutomationRun', automationRunSchema);
