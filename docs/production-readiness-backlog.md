# Storefront changes and production backlog

## Changes in this update

- Replaced the hard-coded garment rack and its sample prices with a homepage hero displaying the newest products from the catalogue API. An empty or unavailable catalogue has an explicit message.
- Homepage category cards now read active categories, counts and images from MongoDB through the existing API. Product and category creation remains available through the admin product editor.
- Removed automatic demo catalogue insertion and automatic trending-flag changes during server startup. Existing MongoDB documents remain untouched. Explicit demo seed scripts still exist for disposable development environments.
- Removed static promotions, unverified partner brands and placeholder social/lookbook links from the active homepage and footer. Kept working store, footwear, customer-care and newsletter links; adjusted the footer grid and email label for smaller screens.
- Moved shop search, filters, sort and pagination to the existing database-backed API. Product counts and filter options come from API responses, and an error message distinguishes a failed request from an empty result. A stable sort tie-breaker prevents arbitrary page ordering.
- Corrected the public variant stock flag used for product-card quick add, and made the featured-product quick add choose an available variant. Removed fabricated review counts and ratings from the shop mapping.
- Labeled the interactive sneaker as an illustration, capped render density, adjusted its controls layout and camera target, and reduced automatic motion when requested by the device.
- Category updates now reject missing parents and changes that create a cycle or a third level. Added regression coverage for this behavior and validation tests for operator-shaped login and catalogue inputs.

## Work required before production

1. Run the integration suite against an isolated MongoDB test database, then run end-to-end checkout, inventory, refund, admin and mobile/browser accessibility tests using real store data. Validate shoes, clothing and wallet categories and the 3D fallback on actual devices.
2. Inventory reservation, order creation, coupon redemption and rollback are separate operations. A process crash or database interruption can leave partial state. Use MongoDB replica-set transactions or a durable reservation and reconciliation design, and load-test concurrent checkouts before taking orders.
3. Rate limits use process-local stores, scheduled jobs run per enabled instance, and uploads can be local to a server. Configure shared rate limiting, single-owner or distributed job scheduling, shared object storage, and verify session and deployment behavior before scaling to multiple instances.
4. Carry out a full security assessment including all routes, authorization, CSRF, dependency advisories, secret handling, uploads, TLS, backups, monitoring and incident recovery. The included validation tests cover only selected NoSQL injection shapes; they are not a complete security audit.
5. Move the separate sale page filters and pagination to the database; it still fetches at most 100 discounted items. Review remaining static storefront copy, store policies, currency display, category navigation, product images and legal claims against actual business settings. Add owner-managed promotion and editorial content when needed.
6. Test production configuration, indexes, backups and restore, monitoring, alerts, capacity and failure recovery. Confirm payment methods and email services end-to-end; card payments are currently disabled.
