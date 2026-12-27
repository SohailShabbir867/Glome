# GLOME payments and catalog operations

## Stripe Checkout

The published catalog is a demo. Keep **Demo store** selected under Checkout in owner settings. Shoppers can save sample cash-on-delivery orders. Demo mode hides bank details and blocks new transfer and card orders. It labels sample orders, suppresses confirmation and status emails and excludes them from sales totals. These orders can still reserve inventory and appear in staff queues. Use a separate database for real sales.

Enable bank transfers only after entering and verifying the account in owner settings. The legacy sample account is blocked. Card checkout uses the official Stripe server SDK and a browser redirect to [hosted Checkout](https://docs.stripe.com/api/checkout/sessions/create). No card number or CVC enters the shop.

1. Verify that the business, currency, domain, merchandise, stock, bank instructions, refund terms and shipping settings are ready for real charges. The published sample catalog is for demonstration. Keep payment mode off during demonstrations.
2. In a development or staging environment with `NODE_ENV=development`, use test credentials and `STRIPE_MODE=test`. Test mode is disabled when `NODE_ENV=production`. Use a separate Stripe sandbox for testing.
3. Add an event destination in Stripe for `https://glome.devsohail.tech/api/v1/stripe/webhook` in the appropriate mode. Subscribe to `checkout.session.completed`, `checkout.session.expired`, `refund.created` and `refund.updated`. Use the webhook signing secret for that endpoint. [Stripe webhook delivery and signature guidance](https://docs.stripe.com/webhooks).
4. Configure `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `STRIPE_MODE` through the server's secret manager or restricted environment file. The current API looks first in `/var/www/glome-repo/server/.env`. Keep the private root environment consistent for releases that regenerate the server file. Keep these values out of Git, chat, Vite variables and browser code.
5. For production, set `APP_URL=https://glome.devsohail.tech` and select `STRIPE_MODE=live` with the live key and webhook secret only when ready to take real payments. Reload only this API with `pm2 reload glome-server --update-env`. Turn off **Demo store** under Checkout in owner settings after staging checks and the switch to verified merchandise. Confirm `/api/v1/settings/public` includes `card` under `paymentMethods`. Confirm deliveries succeed in the Stripe dashboard. Never use real card information for integration tests.

### Processing and recovery

- Checkout uses a server-priced order and one idempotency key per reserved order. Sessions support USD, EUR, GBP, CAD, AUD, AED and PKR, subject to the Stripe account's currency support. Each uses two decimal places. See [Stripe currencies](https://docs.stripe.com/currencies).
- Returning to the order page does not mark payment complete. The backend verifies the event signature, mode, session, order, payment intent, amount and currency. Staff cannot manually mark a card payment as paid. Pending card orders cannot ship.
- An unpaid session can be resumed from the customer's order page and expires after an hour. Keep scheduled jobs enabled on one instance to reconcile missed deliveries or abandoned starts. Inspect pending orders and webhook failures before rotating credentials or disabling the integration.
- Process full refunds in Stripe. A successful matching full refund unlocks the return or cancellation flow. Partial or multiple refunds require manual reconciliation. Confirm the provider's records before making inventory adjustments.
- Before going live, exercise a provider-backed sandbox payment, decline, duplicate webhook, failed delivery, expiration and refund. The automated suite uses test signatures and a stub checkout session. It never makes a charge.

## Product photography

Admin uploads are decoded with a pixel limit and stored in MongoDB as WebP. Large sources receive a smaller card rendition. Product records hold URLs and swatch names. Immutable media URLs are content hashes. Existing public URLs still work. Keep media in database backups and review unattached media before any cleanup.

In the product editor, define the variants and then use each photo's colour menu. A shared photo is visible for all colours. A specific colour takes priority over shared detail shots. Keep at least one photo for every swatch. Each image is decoded by the browser. No customer needs to download an archive.

The demo expansion comprises eight new products and photo assignments on 24 existing products. No automatic startup or deployment seed runs. Five photos were selected through web search from the [Unsplash library](https://unsplash.com/license).

- [Studio Crew T-Shirt](https://unsplash.com/photos/white-crew-neck-t-shirt-elbKS4DY21g)
- [Ivory Low Top Sneakers](https://unsplash.com/photos/a-pair-of-white-sneakers-on-a-black-surface-ZDOu-1DQxrg)
- [Stone Mesh Runner](https://unsplash.com/photos/a-person-holding-up-a-white-sneaker-in-front-of-a-window-Hl0gJVOqgUE)
- [Cognac Snap Wallet](https://unsplash.com/photos/brown-leather-bifold-wallet-on-gray-concrete-floor-Zf80cYcxSFA)
- [Mahogany Bifold Wallet](https://unsplash.com/photos/brown-leather-bifold-wallet-on-table-na8l3EPqpvY)

The other 27 products use generated studio previews in the colours offered. The source sheets are documented in [the artwork notes](storefront-artwork.md). Replace sample photos, descriptions, ratings, inventory and prices with verified merchandise data before live trading. No demonstration purchase or fabricated order is needed to put a product on sale. Set its percentage discount in the product editor.
