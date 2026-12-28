# GLOME post-deploy storefront check

Date: 2026-12-28
Site: https://glome.devsohail.tech

## Coverage and findings

- Home and the public shop loaded. A pre-fix visit to `/shop?q=loafers` showed all 32 products because the landing tile used `q`, while `ShopPage` reads `cat` for category filters and `search` for text search.
- `/shop?cat=loafers` returned the expected single product. The related `sneakers`, `boots`, and outerwear landing tiles also used `q` in the current main source. Updated those four tiles to the supported `cat` parameter.
- Product detail loaded. Selecting Deep Navy and US 9 updated the displayed option and the `variant` URL value.
- Search remains an unresolved live issue: `/shop?search=loafers` and `/shop?search=wallet` each displayed zero products, even though the unfiltered catalog contains matching products. The browser observed the expected client request `/api/v1/products?page=1&limit=9&q=wallet&sort=popular`; backend response/index behavior needs follow-up.
- Bag and checkout were inspected using the existing browser session. Checkout identified a staff account and disabled order placement. No cart edit, order submission, payment, or production data write was made.

## Validation

- Focused regression: `npm run test:shop-links` passed (1 test).
- Existing client suite: 41 passed, 0 failed.
- Client lint passed.
- Client production build passed.
- The browser reported a blocked Cloudflare Insights beacon under the deployed CSP and one Google Fonts cache miss; storefront content still rendered.

## Change

- Branch: `fix/storefront-query-param`
- Commit: `7d856f67631c8466b79e3292577d0e4a7b3cc897`
- Pushed to `origin/fix/storefront-query-param`; main was not changed.
