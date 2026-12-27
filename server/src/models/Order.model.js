import mongoose from 'mongoose';
import { ORDER_STATUS, ORDER_STATUS_LIST } from '../constants/orderStatus.js';
import { PAYMENT_METHOD, PAYMENT_STATUS } from '../constants/index.js';

const itemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    variantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    // Snapshot fields: an order must keep showing what the customer bought,
    // even if the product is renamed, repriced or deleted later.
    name: { type: String, required: true },
    slug: String,
    image: String,
    sku: String,
    size: String,
    color: String,
    price: { type: Number, required: true, min: 0 }, // unit price paid
    cost: { type: Number, default: 0, min: 0 }, // unit cost at the time of sale, for profit reports
    quantity: { type: Number, required: true, min: 1 },
    returnedQuantity: { type: Number, default: 0, min: 0 },
  },
  { _id: true },
);

const addressSnapshot = new mongoose.Schema(
  {
    fullName: { type: String, required: true },
    phone: { type: String, required: true },
    line1: { type: String, required: true },
    line2: String,
    city: { type: String, required: true },
    state: String,
    postalCode: String,
    country: { type: String, default: 'Pakistan' },
  },
  { _id: false },
);

const historySchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUS_LIST, required: true },
    note: String,
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    // Preserve demo provenance if the owner later turns on live sales.
    isDemo: { type: Boolean, default: false },
    orderNumber: { type: String, unique: true },
    idempotencyKey: { type: String },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    items: {
      type: [itemSchema],
      validate: [(v) => v.length > 0, 'An order needs at least one item'],
    },
    shippingAddress: { type: addressSnapshot, required: true },

    status: { type: String, enum: ORDER_STATUS_LIST, default: ORDER_STATUS.PENDING },
    statusHistory: [historySchema],

    payment: {
      method: { type: String, enum: Object.values(PAYMENT_METHOD), default: PAYMENT_METHOD.COD },
      status: {
        type: String,
        enum: Object.values(PAYMENT_STATUS),
        default: PAYMENT_STATUS.PENDING,
      },
      // Bind the hosted session to one order and freeze its mode and currency at purchase.
      sessionId: String,
      mode: String,
      currency: String,
      paidAt: Date,
      reference: String,
      refund: {
        amount: Number,
        reason: String,
        reference: String,
        refundedAt: Date,
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      },
    },

    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    shippingFee: { type: Number, default: 0, min: 0 },
    tax: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    couponCode: String,

    tracking: { courier: String, trackingNumber: String, shippedAt: Date, deliveredAt: Date },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    customerNote: { type: String, maxlength: 500 },
    internalNote: { type: String, maxlength: 1000 },
    cancelReason: String,

    // Automation flag so the review request goes out once.
    reviewRequestSentAt: Date,
  },
  { timestamps: true },
);

// Support direct provider refund lookups without scanning unrelated orders.
orderSchema.index({ 'payment.reference': 1 }, { sparse: true });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ assignedTo: 1, status: 1 });
orderSchema.index(
  { user: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $exists: true, $type: 'string' } },
  },
);

export const Order = mongoose.model('Order', orderSchema);
