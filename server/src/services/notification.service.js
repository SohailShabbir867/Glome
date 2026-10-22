import { Notification } from '../models/Notification.model.js';
import { logger } from '../utils/logger.js';

// Creates an in-app notification. Never throws: a failed notification must not fail the request.
export const notify = async ({ user, role, type, title, body, link }) => {
  try {
    return await Notification.create({ user, role, type, title, body, link });
  } catch (err) {
    logger.warn('Could not create notification:', err.message);
    return null;
  }
};

// A user sees notifications aimed at them, or at their role.
const visibleTo = (user) => ({ $or: [{ user: user._id }, { role: user.role }] });

export const listNotifications = async (user, { limit = 30 } = {}) => {
  const items = await Notification.find(visibleTo(user)).sort({ createdAt: -1 }).limit(limit).lean();
  const mapped = items.map((n) => ({
    ...n,
    read: n.readBy?.some((id) => id.equals(user._id)) ?? false,
    readBy: undefined,
  }));
  return { items: mapped, unread: mapped.filter((n) => !n.read).length };
};

export const markRead = async (user, id) =>
  Notification.updateOne({ _id: id, ...visibleTo(user) }, { $addToSet: { readBy: user._id } });

export const markAllRead = async (user) =>
  Notification.updateMany(
    { ...visibleTo(user), readBy: { $ne: user._id } },
    { $addToSet: { readBy: user._id } },
  );
