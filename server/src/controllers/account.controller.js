import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as account from '../services/account.service.js';
import * as notifications from '../services/notification.service.js';

export const updateProfile = asyncHandler(async (req, res) =>
  sendSuccess(res, { message: 'Profile updated', data: { user: await account.updateProfile(req.user._id, req.validated.body) } }),
);

export const addAddress = asyncHandler(async (req, res) =>
  sendSuccess(res, { statusCode: 201, message: 'Address saved', data: await account.addAddress(req.user._id, req.validated.body) }),
);

export const updateAddress = asyncHandler(async (req, res) =>
  sendSuccess(res, {
    message: 'Address updated',
    data: await account.updateAddress(req.user._id, req.params.id, req.validated.body),
  }),
);

export const removeAddress = asyncHandler(async (req, res) =>
  sendSuccess(res, { message: 'Address removed', data: await account.removeAddress(req.user._id, req.params.id) }),
);

export const wishlist = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await account.getWishlist(req.user._id) }),
);

export const wishlistIds = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await account.wishlistIds(req.user._id) }),
);

export const toggleWishlist = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await account.toggleWishlist(req.user._id, req.params.id) }),
);

export const getCart = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await account.getCart(req.user._id) }),
);

export const saveCart = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await account.saveCart(req.user._id, req.validated.body.items) }),
);

export const mergeCart = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await account.mergeCart(req.user._id, req.validated.body.items) }),
);

export const listNotifications = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await notifications.listNotifications(req.user) }),
);

export const markNotificationRead = asyncHandler(async (req, res) => {
  await notifications.markRead(req.user, req.params.id);
  return sendSuccess(res, { message: 'Marked as read' });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await notifications.markAllRead(req.user);
  return sendSuccess(res, { message: 'All caught up' });
});
