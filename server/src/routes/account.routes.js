import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middlewares/validate.middleware.js';
import { protect } from '../middlewares/auth.middleware.js';
import { idParams, objectId } from '../validators/common.js';
import { addressBody, profileBody } from '../validators/auth.validator.js';
import * as ctrl from '../controllers/account.controller.js';

const router = Router();
router.use(protect);

const cartItems = z.object({
  items: z
    .array(
      z.object({
        product: objectId,
        variantId: objectId,
        quantity: z.coerce.number().int().min(1).max(20),
      }),
    )
    .max(50),
});

router.patch('/profile', validate({ body: profileBody }), ctrl.updateProfile);

router.post('/addresses', validate({ body: addressBody }), ctrl.addAddress);
router.put('/addresses/:id', validate({ params: idParams, body: addressBody.partial() }), ctrl.updateAddress);
router.delete('/addresses/:id', validate({ params: idParams }), ctrl.removeAddress);

router.get('/wishlist', ctrl.wishlist);
router.get('/wishlist/ids', ctrl.wishlistIds);
router.post('/wishlist/:id', validate({ params: idParams }), ctrl.toggleWishlist);

router.get('/cart', ctrl.getCart);
router.put('/cart', validate({ body: cartItems }), ctrl.saveCart);
router.post('/cart/merge', validate({ body: cartItems }), ctrl.mergeCart);

router.get('/notifications', ctrl.listNotifications);
router.post('/notifications/read-all', ctrl.markAllNotificationsRead);
router.post('/notifications/:id/read', validate({ params: idParams }), ctrl.markNotificationRead);

export default router;
