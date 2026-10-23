# Specification: Production Upgrade, Role-Based Access & Security Surveillance Architecture

## Executive Summary
This document specifies the transition of the Glome E-Commerce platform from mock-assisted development to production-grade architecture. The update synchronizes role-based access control (RBAC) across server and client, designates `shabbirsohail33@gmail.com` as the primary Super Administrator, establishes hardened JWT and HTTP-only cookie session handling with automatic refresh token rotation, completely removes surveillance access from sales representatives, provides a dedicated high-end CCTV Security Dashboard accessible directly from the Super Admin sidebar, and wires real API analytics and interactive controls into the Admin Dashboard.

## Key Design Principles & Color Palette
The project design tokens are strictly preserved:
- `DK`: `#012D1D` (Obsidian Forest Green)
- `BTN`: `#8E4E14` (Cognac Leather / Warm Brown)
- `ACC`: `#FFAB69` (Peach Gold Accent)
- `CR`: `#F7F4EF` (Cream / Off-white Background)
- `BORDER`: `#E8E2D9` (Stone Warm Border)

---

## 1. Role-Based Access Control (RBAC) & Super Admin Account

### 1.1 Server Roles Definition
Synchronize `server/src/constants/roles.js` with all recognized platform roles:
- `ROLES.SUPER_ADMIN = 'super_admin'`
- `ROLES.ADMIN = 'admin'`
- `ROLES.SECURITY = 'security'`
- `ROLES.SALES = 'sales'`
- `ROLES.SALES_MANAGER = 'sales_manager'`
- `ROLES.INVENTORY_MANAGER = 'inventory_manager'`
- `ROLES.CUSTOMER = 'customer'`

Update `STAFF_ROLES` to include:
`[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SECURITY, ROLES.SALES, ROLES.SALES_MANAGER, ROLES.INVENTORY_MANAGER]`.

### 1.2 Database Model Alignment
- Update `server/src/models/User.model.js` enum for `role` to use the full `ROLE_LIST`.
- Add `permissions` array field `[String]` to `User.model.js` so custom granular permissions persist in MongoDB.

### 1.3 Super Admin Seeding & Bootstrap
- Configure `shabbirsohail33@gmail.com` (password: `sohail123#`) as the Super Administrator in:
  - `server/src/bootstrap.js`: create on startup if missing.
  - `server/src/seed/seed.js`: demo admin account.
  - `client/src/features/auth/authSlice.js`: default initial state user.

---

## 2. Authentication, Session & Token Management

### 2.1 Backend Token Lifecycle
- `signAccessToken`: 15-minute expiration, containing `sub` (User ID) and `role`.
- `signRefreshToken`: 7-day expiration, stored hashed in User document, rotated on `/api/v1/auth/refresh`.
- Refresh token sent as `httpOnly`, `sameSite: 'lax'`, `path: '/api/v1/auth'` cookie named `glome_refresh`.
- Protect and Authorize middlewares updated to allow `super_admin` universal access across all routes.

### 2.2 Client-Side Axios Response Interceptor
- Update `client/src/lib/api.js`:
  - Request interceptor attaches `Authorization: Bearer <accessToken>`.
  - Response interceptor intercepts `401 Unauthorized`.
  - When a 401 occurs, it halts outgoing requests, calls `POST /api/v1/auth/refresh` with cookies (`withCredentials: true`), updates Redux store with the new access token, and retries the queued requests.
  - If refresh fails, it clears credentials and safely redirects unauthenticated users.

### 2.3 Real Authentication Flows
- In `client/src/features/auth/pages/LoginPage.jsx`:
  - Remove `setTimeout` mock login.
  - Execute real `post('/auth/login', { email, password })`.
  - Update quick demo login to use real credentials for Super Admin (`shabbirsohail33@gmail.com`), Sales, Security, and Customer.
- In `client/src/features/auth/pages/RegisterPage.jsx`:
  - Remove `setTimeout` mock register.
  - Execute real `post('/auth/register', { name, email, password })`.

---

## 3. Dedicated Security Surveillance Dashboard & Access Isolation

### 3.1 Strict Role Isolation
- **Sales Representatives (`sales`, `sales_manager`)**:
  - Completely stripped of any camera or surveillance views.
  - `SalesDashboardPage.jsx`: Remove `cameras` state, remove CCTV tab button, remove camera feed card rendering.
  - `DashboardLayout.jsx`: Never display CCTV Surveillance in sales navigation.
- **Admin Dashboard (`/admin`)**:
  - Overview screen focuses entirely on sales performance, analytics, orders, and inventory.
  - The embedded live camera feeds block is removed from the overview so business analytics are clean and uncluttered.
  - A prominent "CCTV Surveillance" navigation item is accessible in the Super Admin sidebar navigation leading to `/admin?tab=security` or `/security`.
- **Security Personnel (`security`) & Super Admin (`super_admin`)**:
  - Full access to the dedicated Security Dashboard.

### 3.2 High-End Security Dashboard UI & UX
- Modern surveillance control room design adhering to project color tokens:
  - Multi-camera live grid with responsive switchers: `1x1` Solo Focus, `2x2` Quad Matrix, `3x3` High-Density Wall.
  - High-definition simulated RTSP canvas streams with realistic On-Screen Display (OSD):
    - Microsecond timestamp ticker (`2026-10-23 15:00:12.482 UTC+5`).
    - Stream resolution, framerate, bitrate indicator (`4K 60FPS • 8.4 Mbps`).
    - Security status: `TLS 1.3 Encrypted Stream`, `Zone: Cash Vault / Perimeter`.
  - Interactive camera controls:
    - Pan-Tilt-Zoom (PTZ) directional control pad.
    - Instant camera snapshot download.
    - Fullscreen expander & optical defog.
    - AI Object Detection Bounding Box toggle (Person, Vehicle, Bag).
  - Camera Management Tab: Add/Edit IP cameras with RTSP address validation, test connection latency, zone assignment, and delete controls.
  - NVR Playback Scrubber: 24-hour visual playback timeline with recorded motion event tags.
  - Facility Lockdown Control: Verified emergency lockdown trigger with visual alert banner.

---

## 4. Admin Dashboard Sales Analytics & Full Interactivity

### 4.1 Real Analytics Integration
- `AdminDashboardPage.jsx` connects to:
  - `/staff/analytics/admin?range=${timeframe}` for Gross Revenue, Net Margin, Orders, and Top Selling Products.
  - `/staff/orders?limit=10` for real incoming customer orders.
  - `/inventory` / `/products` for real stock levels and low-inventory warnings.
- `EcommercePerformanceChart.jsx`:
  - Wire up timeframe selector buttons (`7D`, `30D`, `90D`, `1Y`) to trigger analytics refetch with the chosen range.
  - Wire up metric toggles (`Revenue` vs `Orders` vs `Avg Order Value`).
  - Render smooth SVG curves with dynamic hover tooltips.

### 4.2 Interactive Controls & Modals
- **Restock Modal**:
  - Fully wired to `/inventory/restock` or inventory state; updates stock amount with real feedback toast.
- **Quick Action Links**:
  - "Add Product" opens product creation modal / navigates to `/admin?tab=products`.
  - "Create Discount" opens promo code generator / navigates to `/admin?tab=discounts`.
  - "Export CSV" triggers `/staff/export/orders` or `/staff/export/customers` file download.
  - "Filter / Category" buttons update the active display filters dynamically.

---

## 5. Incremental Git Commit Strategy
Every logical modification will be accompanied by an individual, focused git commit:
1. `feat(roles): synchronize staff and security roles in backend and user model`
2. `feat(auth): seed shabbirsohail33@gmail.com super admin and bootstrap credentials`
3. `feat(api): implement axios 401 refresh interceptor and cookie session handling`
4. `feat(auth): wire real backend login and registration in client`
5. `feat(security): remove cctv access from sales dashboard and enforce strict rbac`
6. `feat(dashboard): remove camera block from admin sales view and add sidebar access`
7. `feat(cctv): overhaul security surveillance dashboard with high-tech ui and ptz controls`
8. `feat(analytics): connect real admin analytics, timeframe filters, and interactive charts`
9. `feat(ui): ensure all admin buttons, modals, restock, and export actions work`
10. `test: verify apis, routing, session lifecycle, and build stability`
