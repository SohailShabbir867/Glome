import mongoose from 'mongoose';
import { EXCHANGE_STATUS } from '../constants/index.js';

// Returns and exchanges.
const exchangeSchema = new mongoose.Schema(
  {
    ticketNumber: { type: String, unique: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['exchange', 'return'], default: 'exchange' },
    items: [
      {
        orderItemId: { type: mongoose.Schema.Types.ObjectId, required: true },
        name: String,
        quantity: { type: Number, min: 1, default: 1 },
        _id: false,
      },
    ],
    reason: { type: String, required: true, maxlength: 500 },
    desiredSize: String,
    status: {
      type: String,
      enum: Object.values(EXCHANGE_STATUS),
      default: EXCHANGE_STATUS.REQUESTED,
      index: true,
    },
    resolutionNote: String,
    handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const Exchange = mongoose.model('Exchange', exchangeSchema);
