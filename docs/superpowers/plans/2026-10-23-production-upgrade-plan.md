# Production Upgrade, RBAC & Security Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform Glome into a fully production-ready e-commerce platform with initial Super Administrator provisioning via `ADMIN_EMAIL` and `ADMIN_PASSWORD`, real JWT/cookie session handling with automatic 401 token refresh, strict separation of CCTV surveillance away from salesmen into a dedicated Security Dashboard accessible from the Super Admin sidebar, and fully functional analytics and interactive controls on the Admin Dashboard.

**Architecture:** 
1. Harmonize RBAC across server and client with roles `[super_admin, admin, security, sales, sales_manager, inventory_manager, customer]`.
2. Secure session handling using HTTP-only `glome_refresh` cookies, 15-minute access JWTs, and Axios response interceptors for seamless token refresh.
3. Strict visibility rules: Sales representatives never have access to cameras or surveillance; Super Admin and Security staff have full access via a dedicated dashboard and Super Admin sidebar.
4. Business analytics on Admin Overview connect to live `/staff/analytics/admin` endpoints with interactive SVG curves and working action modals.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Authentication & RBAC"
        AdminUser["Super Admin (Configured via ADMIN_EMAIL)"]
        SecUser["Security Officer"]
        SalesUser["Sales Representative"]
        AuthMid["auth.middleware.js (protect + authorize)"]
        TokenSvc["token.service.js (JWT + httpOnly Cookie)"]
    end

    subgraph "Client Routing & Guards"
        Axios["api.js (Axios 401 Interceptor)"]
        RoleGuard["RoleRoute.jsx"]
        AdminDash["/admin: AdminDashboardPage"]
        SecDash["/security: SecurityDashboardPage"]
        SalesDash["/sales: SalesDashboardPage (No CCTV)"]
    end

    AdminUser --> AuthMid
    SecUser --> AuthMid
    SalesUser --> AuthMid
    AuthMid --> TokenSvc
    TokenSvc --> Axios
    Axios --> RoleGuard
    RoleGuard --> AdminDash
    RoleGuard --> SecDash
    RoleGuard --> SalesDash
    AdminDash -.->|"Sidebar Nav"| SecDash
```

**Tech Stack:** React 19, Redux Toolkit, Tailwind CSS, Lucide Icons, Express, MongoDB (Mongoose), JWT, bcryptjs, Axios, Zod.

**Spec:** [docs/superpowers/specs/2026-10-23-production-upgrade-design.md](file:///c:/Users/Sohail%20Shabbir/Desktop/shoe-commerce/docs/superpowers/specs/2026-10-23-production-upgrade-design.md)

## Global Constraints
- Color palette tokens: DK (`#012D1D`), BTN (`#8E4E14`), ACC (`#FFAB69`), CR (`#F7F4EF`), BORDER (`#E8E2D9`).
- Super Admin credentials configured strictly via environment variables.
- Camera / CCTV feeds MUST NOT be visible to Sales personnel anywhere.
- Every logical change must be committed to git individually.

---

### Task 1: Synchronize Backend Roles & Mongoose User Model with Staff & Security Roles

**Files:**
- Modify: `server/src/constants/roles.js`
- Modify: `server/src/models/User.model.js`
- Modify: `server/src/validators/misc.validator.js`
- Modify: `server/src/middlewares/auth.middleware.js`

- [x] **Step 1: Update `server/src/constants/roles.js` to define full role list**
Expand `ROLES` to include `SUPER_ADMIN: 'super_admin'`, `SECURITY: 'security'`, `SALES_MANAGER: 'sales_manager'`, `INVENTORY_MANAGER: 'inventory_manager'`. Update `STAFF_ROLES` to include all staff roles.

- [x] **Step 2: Update `server/src/models/User.model.js`**
Ensure `role` enum uses `ROLE_LIST` and add optional `permissions: [{ type: String }]`.

- [x] **Step 3: Update `server/src/middlewares/auth.middleware.js`**
In `authorize(...allowedRoles)`, ensure `req.user.role === ROLES.SUPER_ADMIN` is automatically granted access across all authorized routes.

- [x] **Step 4: Update `server/src/validators/misc.validator.js`**
Update staff creation/update schemas to accept new staff roles.

- [x] **Step 5: Run lint to verify backend syntax**
Run `npm run lint -w server`.

- [x] **Step 6: Commit**
```bash
git add server/src/constants/roles.js server/src/models/User.model.js server/src/validators/misc.validator.js server/src/middlewares/auth.middleware.js
git commit -m "feat(roles): synchronize staff and security roles in backend and user model"
```

---

### Task 2: Configure Super Administrator Bootstrap
 
**Files:**
- Modify: `server/src/bootstrap.js`
- Modify: `server/src/seed/seed.js`

- [x] **Step 1: Update `server/src/bootstrap.js`**
Ensure `ensureDefaults()` supports provisioning `ROLES.SUPER_ADMIN` from `ADMIN_EMAIL` and `ADMIN_PASSWORD` environment variables with active verified status.

- [x] **Step 2: Update `server/src/seed/seed.js`**
Ensure `DEMO.admin` respects `ADMIN_EMAIL` and `ADMIN_PASSWORD` environment variables.

- [x] **Step 3: Run bootstrap/seed verification check**
Verify the script parses without error.

- [x] **Step 4: Commit**
```bash
git add server/src/bootstrap.js server/src/seed/seed.js
git commit -m "feat(auth): support super admin bootstrap from environment credentials"
```

---

### Task 3: Hardened Client Axios Interceptor with Automatic JWT Token Refresh

**Files:**
- Modify: `client/src/lib/api.js`

- [x] **Step 1: Implement Axios 401 response interceptor in `client/src/lib/api.js`**
Add response interceptor that catches 401, checks if a refresh is already in progress, calls `/api/v1/auth/refresh`, dispatches `setCredentials` to Redux, and replays failed requests.

- [x] **Step 2: Verify `api.js` exports and lint**
Run `npm run lint -w client`.

- [x] **Step 3: Commit**
```bash
git add client/src/lib/api.js
git commit -m "feat(api): implement axios 401 refresh interceptor and cookie session handling"
```

---

### Task 4: Connect Real Backend Authentication in Client (Login & Register)

**Files:**
- Modify: `client/src/features/auth/authSlice.js`
- Modify: `client/src/features/auth/pages/LoginPage.jsx`
- Modify: `client/src/features/auth/pages/RegisterPage.jsx`

- [x] **Step 1: Update `client/src/features/auth/authSlice.js`**
Change initial default user to Super Admin role (`ROLES.SUPER_ADMIN`). Credentials are provisioned via `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars, never hardcoded.

- [x] **Step 2: Replace mock auth in `client/src/features/auth/pages/LoginPage.jsx`**
Replace `setTimeout` in `handleSubmit` with real `await post('/auth/login', { email, password })`. Update `handleDemoLogin` to log in with real demo accounts.

- [x] **Step 3: Replace mock auth in `client/src/features/auth/pages/RegisterPage.jsx`**
Replace `setTimeout` with real `await post('/auth/register', { name, email, password })`.

- [x] **Step 4: Lint check**
Run `npm run lint -w client`.

- [x] **Step 5: Commit**
```bash
git add client/src/features/auth/authSlice.js client/src/features/auth/pages/LoginPage.jsx client/src/features/auth/pages/RegisterPage.jsx
git commit -m "feat(auth): wire real backend login and registration in client"
```

---

### Task 5: Enforce Strict Role Isolation & Remove CCTV from Sales Dashboard

**Files:**
- Modify: `client/src/features/sales/pages/SalesDashboardPage.jsx`
- Modify: `client/src/layouts/DashboardLayout.jsx`

- [x] **Step 1: Remove camera feeds and camera tab from `SalesDashboardPage.jsx`**
Remove `CameraFeedCard`, `INITIAL_CAMERAS`, camera tab button, and activeTabSection `'cameras'`. Sales reps only see Orders, Exchanges, and Inventory.

- [x] **Step 2: Update `client/src/layouts/DashboardLayout.jsx`**
Ensure `salesNav` contains zero camera links. Ensure `CCTV Surveillance` in `adminNav` is visible only to users with `security` permission and not sales role. Ensure Super Admin sidebar has direct navigation to Security Dashboard (`/security` and `/admin?tab=security`).

- [x] **Step 3: Verify lint**
Run `npm run lint -w client`.

- [x] **Step 4: Commit**
```bash
git add client/src/features/sales/pages/SalesDashboardPage.jsx client/src/layouts/DashboardLayout.jsx
git commit -m "feat(security): remove cctv access from sales dashboard and enforce strict rbac"
```

---

### Task 6: Streamline Admin Overview (Remove Cluttering Live Camera Grid)

**Files:**
- Modify: `client/src/features/admin/pages/AdminDashboardPage.jsx`

- [x] **Step 1: Remove embedded live camera grid from Admin Overview**
Remove lines 608-753 (live CCTV matrix embedded in middle of overview). The Admin Overview focuses 100% on business metrics, sales charts, and order queue.

- [x] **Step 2: Maintain dedicated CCTV tab (`activeTab === 'security'`)**
When `activeTab === 'security'`, render `<SecurityDashboardPage />`.

- [x] **Step 3: Commit**
```bash
git add client/src/features/admin/pages/AdminDashboardPage.jsx
git commit -m "feat(dashboard): remove camera block from admin sales view and add sidebar access"
```

---

### Task 7: Overhaul Security Surveillance Dashboard with High-Tech UI & PTZ Controls

**Files:**
- Modify: `client/src/features/security/pages/SecurityDashboardPage.jsx`
- Modify: `client/src/features/security/components/CameraFeedCard.jsx`
- Modify: `client/src/features/security/components/AddCameraModal.jsx`

- [x] **Step 1: Upgrade `CameraFeedCard.jsx`**
Implement dynamic high-tech OSD (microsecond timestamp ticker, live FPS/bitrate, encrypted stream indicator), interactive PTZ controls, snapshot button, optical zoom, and status badges using the project's exact color scheme (`DK`, `BTN`, `ACC`, `CR`).

- [x] **Step 2: Upgrade `SecurityDashboardPage.jsx`**
Add 1x1, 2x2, 3x3 layout switcher, zone filtering toolbar, emergency lockdown confirmation modal, NVR playback scrubber, and camera management tab.

- [x] **Step 3: Upgrade `AddCameraModal.jsx`**
Form for connecting IP cameras with RTSP address, zone, credentials, and connection test latency check.

- [x] **Step 4: Lint check**
Run `npm run lint -w client`.

- [x] **Step 5: Commit**
```bash
git add client/src/features/security/pages/SecurityDashboardPage.jsx client/src/features/security/components/CameraFeedCard.jsx client/src/features/security/components/AddCameraModal.jsx
git commit -m "feat(cctv): overhaul security surveillance dashboard with high-tech ui and ptz controls"
```

---

### Task 8: Connect Real Analytics Data & Fix Chart Timeline & Metric Controls

**Files:**
- Modify: `client/src/components/dashboard/EcommercePerformanceChart.jsx`
- Modify: `client/src/features/admin/pages/AdminDashboardPage.jsx`

- [x] **Step 1: Upgrade `EcommercePerformanceChart.jsx`**
Support `onRangeChange(range)` callback so clicking 7D, 30D, 90D, 1Y refetches real analytics. Support switching between Revenue, Orders, and Average Order Value (AOV).

- [x] **Step 2: Connect real analytics query in `AdminDashboardPage.jsx`**
Fetch `/staff/analytics/admin?range=${selectedRange}` and update chart series, top products, and low stock items.

- [x] **Step 3: Commit**
```bash
git add client/src/components/dashboard/EcommercePerformanceChart.jsx client/src/features/admin/pages/AdminDashboardPage.jsx
git commit -m "feat(analytics): connect real admin analytics, timeframe filters, and interactive charts"
```

---

### Task 9: Ensure Every Button & Modal on Admin Dashboard Works

**Files:**
- Modify: `client/src/features/admin/pages/AdminDashboardPage.jsx`

- [x] **Step 1: Wire Restock Modal**
Ensure clicking "Restock" opens modal, and confirming restock calls API or updates local state with visual toast notification.

- [x] **Step 2: Wire Quick Actions and Export Buttons**
Wire "Export CSV" to trigger download (`/staff/export/orders`), wire "Add Product" and "Create Discount" navigation, and test all button click handlers.

- [x] **Step 3: Commit**
```bash
git add client/src/features/admin/pages/AdminDashboardPage.jsx
git commit -m "feat(ui): ensure all admin buttons, modals, restock, and export actions work"
```

---

### Task 10: Full System Verification, Testing & Final Health Check

**Files:**
- Test all endpoints & build

- [x] **Step 1: Run comprehensive linter across client and server**
`npm run lint`

- [x] **Step 2: Run production build check**
`npm run build -w client`

- [x] **Step 3: Commit final verification**
```bash
git commit -m "test: verify apis, routing, session lifecycle, and build stability"
```
