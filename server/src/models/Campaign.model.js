import mongoose from 'mongoose';
import { CAMPAIGN_STATUS, CAMPAIGN_SEGMENT } from '../constants/index.js';

const campaignSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    subject: { type: String, required: true, trim: true, maxlength: 160 },
    preheader: { type: String, trim: true, maxlength: 160 },
    headline: { type: String, trim: true, maxlength: 160 },
    body: { type: String, required: true, maxlength: 10000 },
    ctaLabel: { type: String, trim: true, maxlength: 40 },
    ctaUrl: { type: String, trim: true },
    couponCode: { type: String, uppercase: true, trim: true },
    segment: {
      type: String,
      enum: Object.values(CAMPAIGN_SEGMENT),
      default: CAMPAIGN_SEGMENT.ALL,
    },
    status: {
      type: String,
      enum: Object.values(CAMPAIGN_STATUS),
      default: CAMPAIGN_STATUS.DRAFT,
      index: true,
    },
    scheduledAt: Date,
    sentAt: Date,
    stats: {
      recipients: { type: Number, default: 0 },
      sent: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },
    sentEmails: [{ type: String }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const Campaign = mongoose.model('Campaign', campaignSchema);
