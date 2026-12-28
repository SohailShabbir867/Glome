import crypto from 'crypto';
import { User } from '../models/User.model.js';
import { Order } from '../models/Order.model.js';
import { AuditLog } from '../models/AuditLog.model.js';
import { EmailLog } from '../models/EmailLog.model.js';
import { Subscriber } from '../models/Subscriber.model.js';
import { ROLES, USER_STATUS, STAFF_ROLES, ROLE_LABELS, ROLE_DESCRIPTIONS } from '../constants/roles.js';
import { REVENUE_STATUSES } from '../constants/orderStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/escapeRegex.js';
import { sendStaffInviteEmail } from './email/email.service.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const generateTempPassword = () => {
  const randomHex = crypto.randomBytes(4).toString('hex');
  return `Glome-${randomHex}9Aa`;
};

const paged = (page, limit, total) => ({ page, limit, total, pages: Math.ceil(total / limit) });

// ---- Customers ----------------------------------------------------------------------------
export const listCustomers = async ({ q, segment, sort, page, limit }) => {
  const filter = { role: ROLES.CUSTOMER };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const day = 86400000;
  if (segment === 'vip') filter['stats.totalSpent'] = { $gte: 300 };
  if (segment === 'new') filter.createdAt = { $gte: new Date(Date.now() - 30 * day) };
  if (segment === 'inactive') filter['stats.lastOrderAt'] = { $lt: new Date(Date.now() - 60 * day) };
  if (segment === 'no_orders') filter['stats.orderCount'] = 0;
  if (segment === 'blocked') filter.status = USER_STATUS.BLOCKED;

  const sorts = {
    recent: { createdAt: -1 },
    spent: { 'stats.totalSpent': -1 },
    orders: { 'stats.orderCount': -1 },
    name: { name: 1 },
  };

  const [items, total] = await Promise.all([
    User.find(filter)
      .sort(sorts[sort || 'recent'])
      .skip((page - 1) * limit)
      .limit(limit)
      .select('name email phone status stats createdAt lastLoginAt marketingOptIn')
      .lean(),
    User.countDocuments(filter),
  ]);
  return { items, meta: paged(page, limit, total) };
};

export const getCustomer = async (id) => {
  const user = await User.findOne({ _id: id, role: ROLES.CUSTOMER });
  if (!user) throw ApiError.notFound('Customer not found');
  const orders = await Order.find({ user: id })
    .sort({ createdAt: -1 })
    .limit(20)
    .select('orderNumber status total createdAt items')
    .lean();
  return { user, orders };
};

export const setCustomerStatus = async (id, status) => {
  const user = await User.findOneAndUpdate({ _id: id, role: ROLES.CUSTOMER }, { status }, { returnDocument: 'after' });
  if (!user) throw ApiError.notFound('Customer not found');
  if (status === USER_STATUS.BLOCKED) await User.updateOne({ _id: id }, { refreshTokens: [] });
  return user;
};

// ---- Staff accounts --------------------------------------------------------------------------
export const listStaff = async () => {
  const staff = await User.find({ role: { $in: STAFF_ROLES } })
    .sort({ role: 1, createdAt: 1 })
    .select('name email phone role title status permissions lastLoginAt createdAt')
    .lean();

  // Per-person performance, so the owner can see who is doing what.
  const perf = await Order.aggregate([
    { $match: { assignedTo: { $in: staff.map((s) => s._id) }, status: { $in: REVENUE_STATUSES } } },
    { $group: { _id: '$assignedTo', orders: { $sum: 1 }, revenue: { $sum: '$total' } } },
  ]);
  const byUser = new Map(perf.map((p) => [p._id.toString(), p]));
  return staff.map((s) => ({
    ...s,
    handledOrders: byUser.get(s._id.toString())?.orders || 0,
    handledRevenue: byUser.get(s._id.toString())?.revenue || 0,
  }));
};

export const createStaff = async ({ name, email, password, role, phone, title, permissions }, actor) => {
  if ((role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN) && actor?.role !== ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden('Only super administrators can assign admin or super admin roles');
  }
  if (await User.exists({ email })) throw ApiError.conflict('An account with this email already exists');

  const tempPassword = password && password.trim() ? password.trim() : generateTempPassword();

  const user = await User.create({
    name,
    email,
    password: tempPassword,
    role,
    phone,
    title,
    permissions: permissions || [],
    isEmailVerified: true,
    mustChangePassword: true,
    marketingOptIn: false,
  });

  const baseUrl = (env.APP_URL || env.CLIENT_URL || 'https://glome.devsohail.tech')
    .split(',')[0]
    .trim()
    .replace(/\/$/, '');
  const loginUrl = `${baseUrl}/login`;

  sendStaffInviteEmail(user, {
    tempPassword,
    roleName: ROLE_LABELS[role] || role,
    roleDescription: ROLE_DESCRIPTIONS[role] || 'Manage store operations according to your assigned duties.',
    loginUrl,
  }).catch((err) => {
    logger.warn(`[admin:createStaff] Failed to send staff invite email to ${user.email}: ${err.message}`);
  });

  return { user, tempPassword };
};

export const updateStaff = async (id, data, actor) => {
  const user = await User.findOne({ _id: id, role: { $in: STAFF_ROLES } });
  if (!user) throw ApiError.notFound('Staff member not found');

  const isSelf = actor ? user._id.equals(actor._id) : false;

  // Protect super_admin from non-super_admin actors
  if (user.role === ROLES.SUPER_ADMIN && actor?.role !== ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden('Only super administrators can modify super administrator accounts');
  }

  // Protect other admins from non-super_admin actors
  if (user.role === ROLES.ADMIN && actor?.role !== ROLES.SUPER_ADMIN && !isSelf) {
    throw ApiError.forbidden('Only super administrators can modify admin accounts');
  }

  // Only super_admin can assign admin or super_admin roles
  if (data.role && (data.role === ROLES.ADMIN || data.role === ROLES.SUPER_ADMIN) && actor?.role !== ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden('Only super administrators can assign admin or super admin roles');
  }

  // Only super_admin can change staff permissions (prevents self-escalation via self-update)
  if (data.permissions !== undefined && actor?.role !== ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden('Only super administrators can modify staff permissions');
  }

  if (isSelf && data.role && data.role !== user.role) {
    throw ApiError.badRequest('You cannot change your own role');
  }
  if (isSelf && data.status === USER_STATUS.BLOCKED) {
    throw ApiError.badRequest('You cannot block your own account');
  }
  // The store must always keep an owner or super admin.
  if ((user.role === ROLES.ADMIN || user.role === ROLES.SUPER_ADMIN) && (data.status === USER_STATUS.BLOCKED || (data.role && data.role === ROLES.CUSTOMER))) {
    const otherAdmins = await User.countDocuments({
      role: { $in: [ROLES.ADMIN, ROLES.SUPER_ADMIN] },
      status: USER_STATUS.ACTIVE,
      _id: { $ne: user._id },
    });
    if (otherAdmins === 0) throw ApiError.badRequest('Keep at least one active admin');
  }

  user.set(data);
  if (data.status === USER_STATUS.BLOCKED) user.refreshTokens = [];
  await user.save();
  return user;
};

export const resetStaffPassword = async (id, password, actor) => {
  const user = await User.findOne({ _id: id, role: { $in: STAFF_ROLES } }).select(
    '+password +refreshTokens',
  );
  if (!user) throw ApiError.notFound('Staff member not found');

  if (user.role === ROLES.SUPER_ADMIN && actor?.role !== ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden('Only super administrators can reset super administrator passwords');
  }

  if (user.role === ROLES.ADMIN && actor?.role !== ROLES.SUPER_ADMIN && !user._id.equals(actor?._id)) {
    throw ApiError.forbidden('Only super administrators can reset admin passwords');
  }

  const tempPassword = password && password.trim() ? password.trim() : generateTempPassword();

  user.password = tempPassword;
  user.mustChangePassword = true;
  user.refreshTokens = [];
  await user.save();

  const baseUrl = (env.APP_URL || env.CLIENT_URL || 'https://glome.devsohail.tech')
    .split(',')[0]
    .trim()
    .replace(/\/$/, '');
  const loginUrl = `${baseUrl}/login`;

  sendStaffInviteEmail(user, {
    tempPassword,
    roleName: ROLE_LABELS[user.role] || user.role,
    roleDescription: 'Your password has been reset by an administrator. Please log in with this temporary password and set a new personal password.',
    loginUrl,
  }).catch((err) => {
    logger.warn(`[admin:resetStaffPassword] Failed to send reset email to ${user.email}: ${err.message}`);
  });

  return { user, tempPassword };
};

// ---- Logs ------------------------------------------------------------------------------------------
export const listAudit = async ({ page, limit, action }) => {
  const filter = action ? { action: new RegExp(`^${escapeRegex(action)}`) } : {};
  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  return { items, meta: paged(page, limit, total) };
};

export const listEmails = async ({ page, limit, type, status }) => {
  const filter = {};
  if (type) filter.type = type;
  if (status) filter.status = status;
  const [items, total, byStatus] = await Promise.all([
    EmailLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    EmailLog.countDocuments(filter),
    EmailLog.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);
  return {
    items,
    meta: paged(page, limit, total),
    totals: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
  };
};

export const listSubscribers = async ({ page, limit, status }) => {
  const filter = status ? { status } : {};
  const [items, total, counts] = await Promise.all([
    Subscriber.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select('-unsubscribeToken').lean(),
    Subscriber.countDocuments(filter),
    Subscriber.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);
  return {
    items,
    meta: paged(page, limit, total),
    totals: Object.fromEntries(counts.map((s) => [s._id, s.count])),
  };
};

