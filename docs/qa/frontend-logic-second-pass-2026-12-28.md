# GLOME frontend logic second-pass review

Date: 2026-12-28

## Status

Local client review and remediation completed on `fix/qa-frontend-second-pass`. The authenticated production admin review is incomplete: OpenBot refused the saved login fill because an evaluate script was still active in another agent tab for this site. No production data was changed.

## Coverage and evidence

| Area | Result | Evidence |
| --- | --- | --- |
| Team permission route and UI | Found and fixed. The sidebar hid Team for regular admins, but direct `/admin/team` navigation still rendered it, and super-admin rows had Edit and Reset buttons for regular admins. The route now requires the `staff` permission; protected rows no longer render those buttons for regular admins. | Source review of `client/src/routes/index.jsx`, `client/src/routes/RoleRoute.jsx`, `client/src/features/dashboard/nav.js`, and `client/src/features/admin/pages/TeamPage.jsx`; targeted `client/tests/admin-team.test.js`. Production behavior remains unverified. |
| Draft status and conflict delete | Client-only status mapping and 409 messaging are covered, but the current local server does not implement the matching API contract: its staff list handles only `active` and `archived`, and there is no `DELETE /staff/products/:id` route. The UI change is not end-to-end ready against this checkout. | `client/tests/admin-products.test.js` passed with a mocked Axios adapter; `server/src/services/product.service.js` and `server/src/routes/catalog.routes.js` confirm the server gap. No live product was created or deleted. |
| KPI currency formatting | Found and fixed inconsistent precision in Revenue and Gross profit headlines. Both now use the standard two-decimal currency formatter; Revenue no longer repeats an exact amount with different precision as its hint. | Source review of `client/src/lib/format.js` and `client/src/features/admin/pages/AdminOverviewPage.jsx`; production dashboard not authenticated. |
| Session recovery | Existing branch changes keep a session pending after transient failures and provide a manual retry; explicit 401 still clears an absent/rejected session. | `client/tests/session.integration.test.js` and `client/tests/requestPolicy.test.js` passed. |
| Checkout quote behavior | Existing branch changes deduplicate identical requests, join in-flight requests, abort stale requests after cart/coupon changes, and allow retry after quote failure. | `client/tests/checkout-quote.test.js` and `client/tests/checkout-settings.test.js` passed. No orders, quotes, or charges were submitted in production. |

## Checks

- Client test suite: 29 passed, 0 failed (`node --test --test-concurrency=1 client/tests/*.test.js`).
- Client lint: passed (`npm run lint -w client`).
- Client production build: passed (`npm run build -w client`).
- Backend tests and production authenticated checks were not run.

## Production browser limitation

The public storefront and sign-in page loaded. A saved QA Admin 3 login matched the site, but OpenBot refused to fill it because an evaluate script was still running in another agent's tab on this site. No retry or alternate login submission was attempted. The route and UI conclusions above are source and fixture/test evidence, not production verification.

## Files changed in this review

- `client/src/routes/RoleRoute.jsx`
- `client/src/routes/roleAccess.js`
- `client/src/routes/index.jsx`
- `client/src/features/admin/pages/TeamPage.jsx`
- `client/src/features/admin/staffPermissions.js`
- `client/src/features/admin/pages/AdminOverviewPage.jsx`
- `client/tests/admin-team.test.js`
- `docs/qa/frontend-logic-second-pass-2026-12-28.md`
