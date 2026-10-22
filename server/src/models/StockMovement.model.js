import mongoose from 'mongoose';

// Ledger of every stock change: sales, restocks, cancellations and manual fixes.
// Lets the owner answer "why did this number change?".
const stockMovementSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    sku: String,
    delta: { type: Number, required: true }, // +10 restock, -1 sale
    stockAfter: { type: Number, required: true },
    reason: {
      type: String,
      enum: ['sale', 'restock', 'cancellation', 'return', 'adjustment', 'initial'],
      required: true,
    },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
    note: String,
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

stockMovementSchema.index({ createdAt: -1 });

export const StockMovement = mongoose.model('StockMovement', stockMovementSchema);
