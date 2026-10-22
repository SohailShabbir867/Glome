import mongoose from 'mongoose';

// The server-side copy of a logged-in customer's cart.
// It lets the cart follow the customer across devices and gives the
// "you left something behind" automation something to look at.
const cartSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        variantId: { type: mongoose.Schema.Types.ObjectId, required: true },
        quantity: { type: Number, required: true, min: 1, max: 20 },
        _id: false,
      },
    ],
    abandonedEmailSentAt: Date,
  },
  { timestamps: true },
);

export const Cart = mongoose.model('Cart', cartSchema);
