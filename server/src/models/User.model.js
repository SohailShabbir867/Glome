import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ROLES, ROLE_LIST, USER_STATUS } from '../constants/roles.js';

const addressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: 'Home' },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, trim: true },
    postalCode: { type: String, trim: true },
    country: { type: String, trim: true, default: 'Pakistan' },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true },
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, minlength: 8, select: false },
    // One Firebase identity can be connected only to one store account.
    firebaseUid: { type: String, select: false },
    connectedProviders: [{ type: String, enum: ['google', 'apple'] }],
    phone: { type: String, trim: true },
    avatar: { url: String, publicId: String },

    role: { type: String, enum: ROLE_LIST, default: ROLES.CUSTOMER },
    status: { type: String, enum: Object.values(USER_STATUS), default: USER_STATUS.ACTIVE },

    title: { type: String, trim: true, maxlength: 80 }, // job title for staff
    permissions: [{ type: String }], // modular dashboard permission keys
    isEmailVerified: { type: Boolean, default: false },
    emailVerificationToken: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    addresses: [addressSchema],
    wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],

    // Marketing consent. Order emails are transactional and always sent.
    marketingOptIn: { type: Boolean, default: false },

    // Customer value, kept up to date whenever an order is placed or delivered.
    // Lets segments ("VIP", "inactive") and the customers table stay fast.
    stats: {
      orderCount: { type: Number, default: 0 },
      totalSpent: { type: Number, default: 0 },
      lastOrderAt: Date,
      winBackSentAt: Date, // automation guard: one win-back email per quarter
    },

    // Account brute-force lockout tracking
    loginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },

    // Hashed refresh tokens, one per signed-in device. Rotated on every refresh with grace window tracking.
    refreshTokens: {
      type: [
        {
          hash: String,
          expiresAt: Date,
          replacesHash: String,
          rotatedAt: Date,
          _id: false,
        },
      ],
      select: false,
    },
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },

    // Force password update upon first login for invited staff
    mustChangePassword: { type: Boolean, default: false },

    // Used to invalidate old tokens after a password change.
    passwordChangedAt: Date,
    lastLoginAt: Date,
  },
  { timestamps: true },
);

// Listing users by role (staff page) and sorting customers by value.
userSchema.index({ role: 1, createdAt: -1 });
userSchema.index({ firebaseUid: 1 }, { unique: true, sparse: true });
userSchema.index({ role: 1, 'stats.totalSpent': -1 });

// Async hook without the `next` callback (works in all current Mongoose versions).
userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
  if (!this.isNew) this.passwordChangedAt = new Date(Date.now() - 1000);
});

userSchema.methods.comparePassword = function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.password);
};

userSchema.methods.changedPasswordAfter = function changedPasswordAfter(tokenIssuedAtSeconds) {
  if (!this.passwordChangedAt) return false;
  return this.passwordChangedAt.getTime() / 1000 > tokenIssuedAtSeconds;
};

userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.firebaseUid;
    delete ret.refreshTokens;
    delete ret.passwordResetToken;
    delete ret.passwordResetExpires;
    delete ret.emailVerificationToken;
    delete ret.emailVerificationExpires;
    delete ret.loginAttempts;
    delete ret.lockUntil;
    delete ret.__v;
    return ret;
  },
});

export const User = mongoose.model('User', userSchema);
