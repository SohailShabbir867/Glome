# GLOME storefront changes and launch checklist

## Demo safety and checkout follow-up

| ID | Change | Verification |
| --- | --- | --- |
| AUTH-01 | Replaced the two database writes in a refresh with one atomic session replacement. Concurrent tabs are compared by request arrival time. | Verify both calls return access, a single cookie rotates, the new cookie works and a late replay is rejected. |
| PAY-03 | The footer, help page, shopping guide and confirmation emails now reflect checkout settings. | Confirm demo disclosures on mobile and check transfer instructions with test data only. |
| PAY-02 | The owner can label the store as a demo and keep monetary payments offline. Bank transfers require opt-in and verified details. | Check the demo label and confirm rejected card and transfer requests leave stock unchanged. |
| ORD-01 | A retry restores each reserved line with a valid ledger entry. Only the winning request saves the address. A failed cart cleanup no longer erases a committed order. | Exercise simultaneous submissions of two products and check both inventory counts and ledger entries. |
| ORD-02 | Added merged quantity and retry key limits. Payment and status changes recheck concurrent updates. | Verify an oversized retry key, repeated lines and a late payment on a cancelled order. |
| UI-07 | Swatches and sizes update the product URL. The mobile purchase bar yields to the inline action and footer. The header houses the guide so it cannot cover the sneaker. | Change colors on a phone, reload and check the selected image and price. |
| OPS-02 | Added an optional prebuilt frontend for memory-constrained hosts. | Build at the exact release commit. Archive only the contents of `client/dist` as `.deploy/client-<full-commit>.tgz` on the server. Pass its independently calculated SHA-256 as `GLOME_CLIENT_SHA256` to `bash deploy/deploy.sh`. A bad checksum or unsafe archive stops deployment. |

## Catalog and checkout release

| ID | Change | Verification |
| --- | --- | --- |
| IMG-01 | Added compressed MongoDB images, thumbnail URLs and swatch assignment in the editor. | Confirm the correct colour in listing, detail, Quick View, wishlist, bag and order snapshots. |
| UI-06 | Added toe perforations, welt, stitching and material batching to the 3D sneaker. Paused rotation when working on a part and added WebGL retry. | Switch between colour presets and individual parts on desktop and mobile. |
| PAY-01 | Added Stripe-hosted Checkout, signed events, expiration, recovery and full refund confirmation. | Run the isolated tests and then the provider-backed sandbox checks in [payment setup](payments-and-catalog.md). |
| OPS-01 | Removed deployment seeding and fixed authenticated backups on the PM2 release path. | Check the backup before each release and schedule a staging restore drill. |

The updated suite passed 77 server tests and 7 client tests with an isolated MongoDB container. Lint, the Vite production build and the production dependency audit also passed. Live card processing remains disabled until the owner configures Stripe.

## Storefront corrections after 3a60846

| ID | Change | How to verify |
| --- | --- | --- |
| UI-01 | Restored the cream and green GLOME design, clouds and jacket photography. Added a featured collection with arrows, touch gestures, keyboard navigation and reduced motion. | Switch between shoes, hoodies, wallets, jackets and shirts. Follow the T-Shirts link beside the other departments. |
| UI-02 | Restored the department banners, best sellers, category links, trending products, seven jackets, brand strip and lookbook. | Inspect both sides of a jacket. Confirm the number of categories, products, brands and prices reflect the active catalogue. Empty product lists disappear and a failed main product request offers a retry. |
| UI-03 | Rebuilt the interactive sneaker with a shaped upper, collar, laces, sole and tread. The controls change the view, finish and colours. A static image covers unsupported rendering. | Rotate the shoe and switch between all four views. Check that selecting a view stops the spin. The studio is a concept preview and links to the footwear catalogue. |
| UI-04 | Updated header navigation, search, chat, mobile drawer positioning, footer links and newsletter layout. | On a narrow screen, open and close the menu and chat, navigate to Shoes from the footer, and confirm the newsletter field fits. |
| UI-05 | Deferred WebGL, dashboard charts and secondary pages. Split out the React runtime for caching. | Inspect the module preload links in the production HTML. The initial page should omit Three.js and admin charts. Scroll to the studio and confirm the viewer loads. |
| CAT-01 | Added category preview images to the existing product count query. Parent filters use active children. | Check a parent category that has only child products and no uploaded category photo. |
| CAT-02 | Made size, colour and availability match a single variant. Separated shirt and T-shirt searches. | Search each department. Filter shoes by a specific colour, size and availability. A different size in stock must not qualify the selected option. |
| CAT-03 | Moved sale tiers, sorting, search and pagination to the API. Added compact mobile controls. | Compare the item count with the matching documents, including discounts exactly at 20% and 30%. |
| CAT-04 | Shared the product adapter, picker and Quick View across the store. Links carry the variant ID. Galleries skip failed uploads and product request errors offer a retry. | Compare the price, original price, size and colour on the card, in Quick View, on the product page and in the bag. Check a sold-out selection and a discounted override. |
| BAG-01 | Limited guest wishlist queries to batches of validated product IDs. Scoped account wishlist queries to the signed-in shopper and removed internal SKU and stock counts from wishlist responses. | Save, reload and remove a guest item. Verify a second signed-in customer cannot see the first customer's saved items. |
| BAG-02 | Separated guest cart merges from account reloads, restored the owner before rendering, and guarded against late account responses. | Add as a guest, sign in and reload. Quantities should remain stable. Switch accounts and verify that the second bag stays independent. |
| BAG-03 | Used variant pricing in the reducer. Restored the chosen option from both bag views, closed the drawer on navigation and kept mobile controls within the screen. | Reopen a product from the drawer. Increase quantity and check the total and count in the full bag. |
| BAG-04 | Based the delivery estimate and tax on public settings and the discounted subtotal. Invalidated the coupon estimate when the bag changes. | Test both sides of the free delivery threshold. Missing settings should defer the estimate to checkout. |

The [campaign artwork notes](storefront-artwork.md) document the generated images and their replacement requirements. The existing jacket rack and the sneaker studio are promotional illustrations. They do not insert products or promise availability. Products, variants, real prices, categories, brands and sale results come from MongoDB through the API.

## Earlier catalogue safeguards retained

- Startup leaves the catalogue and trending flags alone. Explicit demo scripts remain available for disposable development databases.
- Admin product and category editing remains available. Category updates reject missing parents, cycles and unsupported levels.
- Search, filters, sorting, counts and pagination run on the server. Stable tie-breaking keeps results ordered across pages. Public product cards use real review counts and availability.

## Earlier local verification for ebd1681

- Run `npm run lint` and `npm run build` from the repository root. On this Windows machine the minified build used a writable workspace temporary directory for esbuild.
- Run `node --test client/tests/storefront.test.js` for the six storefront regression tests. The client CI job now includes this command.
- Run `npm test -w server` only with `TEST_MONGO_URI` pointing at an isolated disposable test database. The suite resets test data. All 74 server tests passed locally, including role checks, input validation, filters, wishlist isolation and cart persistence.
- `npm audit --omit=dev` reported zero known production dependency vulnerabilities at the time of testing. This does not establish application security.
- Local browser checks used a separate preview database with temporary products and placeholder photography. Widths ranged from 320 to 1366 CSS pixels. Checked homepage navigation, jacket views, the sneaker, mobile filters, Quick View, the bag, guest wishlist, sale controls and footer. Verified the compiled homepage and WebGL viewer separately from the development server.
- No production database migration, catalogue import, real order, payment or deployment was performed.

## Remaining launch work

1. **Order reliability** — Inventory reservation, order creation, coupon redemption and rollback use separate operations. Address interrupted requests with replica-set transactions or a durable reservation and recovery process. Exercise concurrent purchases of the last unit and retry after a crash.
2. **Multiple instances** — Move process-local rate limits to a shared store, coordinate scheduled jobs and configure shared upload storage. Test simultaneous cart edits across devices, refresh retries, failover and traffic at expected peak volume.
3. **Security** — The database is MongoDB. Tests cover selected NoSQL operator inputs, authentication and authorization paths. Review every route, CSRF protection, secrets, TLS, upload restrictions, logging and recovery procedures before launch.
4. **Store acceptance** — Check the real department slugs and merchandise against the campaign, review currency and policies, and complete checkout, cancellation, refund, inventory, staff and email tests in staging. Card payments remain disabled. Confirm actual payment methods before taking orders.
5. **Devices and accessibility** — Verify touch gestures, reduced motion, keyboard and screen reader behavior, slow networks, low-memory devices and the fallback on hardware without WebGL.
6. **Operations** — Review production indexes and query plans at realistic catalogue size. Test backups and restores, monitoring, alerts, rollback and incident recovery before releasing.
