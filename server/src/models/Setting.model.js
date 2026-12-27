import mongoose from 'mongoose';

// One document for the whole store. Read it through settings.service.js.
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'store', unique: true },
    store: {
      // Owner-controlled preview mode keeps the sample catalog separate from live payments.
      demo: { type: Boolean, default: false },
      name: { type: String, default: 'Glome' },
      email: { type: String, default: 'glome@devsohail.tech' },
      phone: { type: String, default: '+92 300 0000000' },
      address: { type: String, default: 'Lahore, Pakistan' },
      currency: { type: String, default: 'USD' },
    },
    shipping: {
      flatFee: { type: Number, default: 5, min: 0 },
      freeShippingThreshold: { type: Number, default: 75, min: 0 },
    },
    taxRate: { type: Number, default: 0, min: 0, max: 40 }, // percent
    bankDetails: {
      // Bank transfers require the owner to explicitly publish verified details.
      enabled: { type: Boolean, default: false },
      bankName: String,
      accountTitle: String,
      accountNumber: String,
      iban: String,
      instructions: String,
    },
    // The owner can switch each automation on or off.
    automation: {
      welcomeEmail: { type: Boolean, default: true },
      orderEmails: { type: Boolean, default: true },
      abandonedCart: { type: Boolean, default: true },
      abandonedCartAfterHours: { type: Number, default: 4, min: 1 },
      lowStockAlerts: { type: Boolean, default: true },
      reviewRequests: { type: Boolean, default: true },
      reviewRequestAfterDays: { type: Number, default: 5, min: 1 },
      winBack: { type: Boolean, default: true },
      winBackAfterDays: { type: Number, default: 60, min: 7 },
      weeklyDigest: { type: Boolean, default: true },
    },
  },
  { timestamps: true },
);

export const Setting = mongoose.model('Setting', settingSchema);
