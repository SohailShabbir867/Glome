# GLOME frontend logic second-pass review

Date: 2026-12-28

## Status

Local client review and remediation completed on `fix/qa-frontend-second-pass`. A read-only production admin smoke check also succeeded with the saved QA Admin 3 login. At the 390 × 844 mobile viewport, the navigation menu opened and exposed the expected admin links; Team was absent for this store administrator, and a document measurement found no horizontal overflow. No production data was changed.

## Coverage and evidence

| Area | Result | Evidence |
| --- | --- | --- |
| Team permission route and UI | Found and fixed. The sidebar hid Team for regular admins, but direct `/admin/team` navigation still rendered it, and super-admin rows had Edit and Reset buttons for regular admins. The route now requires the `staff` permission; protected rows no longer render those buttons for regular admins. | Source review of `client/src/routes/index.jsx`, `client/src/routes/RoleRoute.jsx`, `client/src/features/dashboard/nav.js`, and `client/src/features/admin/pages/TeamPage.jsx`; targeted `client/tests/admin-team.test.js`. Production mobile navigation check passed for a signed-in QA Admin 3: menu opened, Team was absent, and document horizontal overflow was false. This confirms the deployed UI behavior only, not deployment of this branch. |
| Draft status and conflict delete | Client-only status mapping and 409 messaging are covered, but the current local server does not implement the matching API contract: its staff list handles only `active` and `archived`, and there is no `DELETE /staff/products/:id` route. The UI change is not end-to-end ready against this checkout. | `client/tests/admin-products.test.js` passed with a mocked Axios adapter; `server/src/services/product.service.js` and `server/src/routes/catalog.routes.js` confirm the server gap. No live product was created or deleted. |
| KPI currency formatting | Found and fixed inconsistent precision in Revenue and Gross profit headlines. Both now use the standard two-decimal currency formatter; Revenue no longer repeats an exact amount with different precision as its hint. | Source review of `client/src/lib/format.js` and `client/src/features/admin/pages/AdminOverviewPage.jsx`; authenticated deployed dashboard showed Revenue `$186.34` and Gross profit `$75.59`. Production was not expected to include this branch's code. |
| Session recovery | Existing branch changes keep a session pending after transient failures and provide a manual retry; explicit 401 still clears an absent/rejected session. | `client/tests/session.integration.test.js` and `client/tests/requestPolicy.test.js` passed. |
| Checkout quote behavior | Existing branch changes deduplicate identical requests, join in-flight requests, abort stale requests after cart/coupon changes, and allow retry after quote failure. | `client/tests/checkout-quote.test.js` and `client/tests/checkout-settings.test.js` passed. No orders, quotes, or charges were submitted in production. |

## Checks

- Client test suite: 29 passed, 0 failed (`node --test --test-concurrency=1 client/tests/*.test.js`).
- Client lint: passed (`npm run lint -w client`).
- Client production build: passed (`npm run build -w client`).
- Backend tests were not run. The production authenticated check was limited to the read-only admin navigation smoke test described below.

## Production browser check

The saved QA Admin 3 login remained active after the previously active GLOME tabs were gone. At 390 × 844 (375 CSS px client width), the admin page rendered its mobile menu button; opening it exposed Overview, Orders, Exchanges, Stock & Inventory, Products, Reviews, Offers & Coupons, Campaigns, Automations, Customers, Messages, Reports, Activity Log, and Settings. Team was absent, as expected for this store administrator. A read-only DOM measurement found `scrollWidth === clientWidth` (375 px), so there was no document-level horizontal overflow. No writes, orders, or payments were submitted. This was a focused navigation and document-overflow check, not a full mobile layout or every-route regression pass, and it reflects the deployed site rather than this un-deployed branch.

## Files changed in this review

- `client/src/routes/RoleRoute.jsx`
- `client/src/routes/roleAccess.js`
- `client/src/routes/index.jsx`
- `client/src/features/admin/pages/TeamPage.jsx`
- `client/src/features/admin/staffPermissions.js`
- `client/src/features/admin/pages/AdminOverviewPage.jsx`
- `client/tests/admin-team.test.js`
- `docs/qa/frontend-logic-second-pass-2026-12-28.md`
