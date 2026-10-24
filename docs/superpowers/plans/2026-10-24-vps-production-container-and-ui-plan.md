# VPS Production Containerization & Comprehensive UI/UX Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a production-ready, Docker containerized deployment of Glome customized for multi-site VPS hosting on isolated ports (Frontend: 5717, Backend: 5007, MongoDB: 27019), wire all missing customer account and success routes, implement role-aware navigation, and refine the storefront and checkout UI.

**Architecture:** 
1. Production multi-stage Docker build for client (Node.js build -> Nginx Alpine SPA server with API/uploads reverse proxy).
2. Hardened Node.js production container for Express backend with top-level `/health` probe and dynamic CORS support.
3. MongoDB 7.0 container with persistent data volume, mapped to VPS port 27019 with healthchecks.
4. Comprehensive client routing restoring the Customer Account portal (`/account/orders`, `/account/profile`, `/account/addresses`), order confirmation (`/order/success/:id`), and role-based header actions.
5. Storefront and checkout UI enhancements aligning strictly with brand tokens (`#012D1D`, `#8E4E14`, `#FFAB69`, `#F7F4EF`, `#E8E2D9`).

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "VPS External Traffic"
        Browser["User Browser"] -->|":5717"| Nginx["Frontend Container (Nginx Alpine)"]
        Browser -->|":5007"| Backend["Backend Container (Node 20 Alpine)"]
    end

    subgraph "Internal Docker Network (glome-network)"
        Nginx -->|"Proxy: /api/v1"| Backend
        Nginx -->|"Proxy: /uploads"| Backend
        Backend -->|"mongo:27017"| Mongo["MongoDB Container (mongo:7.0)"]
    end

    subgraph "Persistence"
        Mongo --> MongoVol[("mongo-data Volume")]
        Backend --> UploadsVol[("server-uploads Volume")]
    end
```

**Tech Stack:** Docker, Docker Compose, Nginx Alpine, Node.js 20, Express, MongoDB Mongoose, React 19, Redux Toolkit, React Router 7, Tailwind CSS v4, Lucide Icons.

**Spec:** [docs/superpowers/specs/2026-10-24-vps-production-container-and-ui-design.md](file:///c:/Users/Sohail%20Shabbir/Desktop/shoe-commerce/docs/superpowers/specs/2026-10-24-vps-production-container-and-ui-design.md)

## Global Constraints
- Frontend Host Port: `5717` (internal Nginx: `80`).
- Backend Host Port: `5007` (internal Express: `5000`).
- MongoDB Host Port: `27019` (internal Mongo: `27017`).
- Brand colors: Primary Forest (`#012D1D`), Button/Leather (`#8E4E14`), Accent Peach (`#FFAB69`), Cream (`#F7F4EF`), Border (`#E8E2D9`).
- Super Admin: `shabbirsohail33@gmail.com` with role `super_admin`.
- Every task must be committed to git individually.

---

### Task 1: Server Top-Level Health Check & Dynamic CORS Configuration

**Files:**
- Modify: `server/src/app.js`
- Modify: `server/src/config/env.js`
- Test: `tests/health.test.js`

- [ ] **Step 1: Update `server/src/app.js` with top-level health probe and flexible CORS**
Add `/health` route before rate limiters returning `{ status: 'ok', uptime, timestamp }`. Support multiple allowed origins in CORS (e.g. `http://localhost:5717`, `http://localhost:5173`, `http://localhost:3000`, `env.CLIENT_URL`).

- [ ] **Step 2: Update `server/src/config/env.js`**
Allow `CLIENT_URL` to accept comma-separated URLs or parse origin arrays cleanly.

- [ ] **Step 3: Run server tests to verify zero regressions**
`npm run test -w server`

- [ ] **Step 4: Commit**
```bash
git add server/src/app.js server/src/config/env.js
git commit -m "feat(server): add top-level health probe and flexible multi-origin cors support"
```

---

### Task 2: Backend Containerization (Server Dockerfile, .dockerignore & Entrypoint)

**Files:**
- Create: `server/Dockerfile`
- Create: `server/.dockerignore`
- Modify: `server/package.json`

- [ ] **Step 1: Create `server/.dockerignore`**
Exclude `node_modules`, `tests`, `.env*`, `.git`, `uploads/*.tmp`.

- [ ] **Step 2: Create `server/Dockerfile`**
Use `node:20-alpine`. Install dependencies (`npm ci --omit=dev`), set user `node`, expose port 5000, add healthcheck via `wget -qO- http://localhost:5000/health || exit 1`.

- [ ] **Step 3: Test backend Docker build**
Run: `docker build -t glome-server:test ./server`
Expected: Successfully built image.

- [ ] **Step 4: Commit**
```bash
git add server/Dockerfile server/.dockerignore
git commit -m "feat(docker): create production dockerfile and dockerignore for server"
```

---

### Task 3: Frontend Containerization (Client Nginx Config & Multi-Stage Dockerfile)

**Files:**
- Create: `client/nginx.conf`
- Create: `client/Dockerfile`
- Create: `client/.dockerignore`

- [ ] **Step 1: Create `client/.dockerignore`**
Exclude `node_modules`, `dist`, `.env*`, `.git`.

- [ ] **Step 2: Create `client/nginx.conf`**
Configure Nginx to serve `/usr/share/nginx/html`, handle SPA fallback (`try_files $uri $uri/ /index.html;`), reverse-proxy `/api/` to `http://server:5000/api/` and `/uploads/` to `http://server:5000/uploads/`, and enable gzip compression.

- [ ] **Step 3: Create `client/Dockerfile`**
Multi-stage build: Stage 1 builds React app (`npm ci` and `npm run build`), Stage 2 uses `nginx:alpine` and copies build output and `nginx.conf`. Expose port 80.

- [ ] **Step 4: Test frontend Docker build**
Run: `docker build -t glome-client:test ./client`
Expected: Successfully built image.

- [ ] **Step 5: Commit**
```bash
git add client/nginx.conf client/Dockerfile client/.dockerignore
git commit -m "feat(docker): create multi-stage nginx dockerfile and spa config for client"
```

---

### Task 4: Docker Compose Orchestration with Custom VPS Ports (5007, 5717, 27019)

**Files:**
- Create: `docker-compose.yml`
- Create: `.env.docker.example`
- Modify: `package.json`

- [ ] **Step 1: Create `docker-compose.yml`**
Define services:
- `mongo`: `mongo:7.0`, port `27019:27017`, volume `mongo-data`, healthcheck.
- `server`: build `./server`, port `5007:5000`, depends_on `mongo` healthy, volume `server-uploads`.
- `client`: build `./client`, port `5717:80`, depends_on `server`.
- Shared bridge network `glome-network`.

- [ ] **Step 2: Create `.env.docker.example`**
Include VPS ports (`CLIENT_HOST_PORT=5717`, `SERVER_HOST_PORT=5007`, `MONGO_HOST_PORT=27019`), JWT secrets, and MongoDB configuration.

- [ ] **Step 3: Add npm helper scripts to root `package.json`**
Add `"docker:build": "docker compose build"`, `"docker:up": "docker compose up -d"`, `"docker:down": "docker compose down"`.

- [ ] **Step 4: Verify compose file syntax**
Run: `docker compose config`
Expected: Valid compose config.

- [ ] **Step 5: Commit**
```bash
git add docker-compose.yml .env.docker.example package.json
git commit -m "feat(docker): add docker-compose orchestration with custom vps ports 5007, 5717, 27019"
```

---

### Task 5: Wire Missing Routes & Customer Account Portal in Router

**Files:**
- Modify: `client/src/routes/index.jsx`

- [ ] **Step 1: Import account pages and layouts in `client/src/routes/index.jsx`**
Import `AccountLayout`, `OrdersPage`, `OrderDetailPage`, `AddressesPage`, `ProfilePage`, `WishlistPage` from `@/features/account/*`.
Import `OrderSuccessPage` from `@/features/checkout/pages/OrderSuccessPage`.
Import `UnsubscribePage` from `@/features/auth/pages/UnsubscribePage`.

- [ ] **Step 2: Mount routes in `router`**
- Under StoreLayout:
  - Add `/account` layout route with children:
    - index: redirect to `orders` or render `OrdersPage`
    - `orders`: `OrdersPage`
    - `orders/:id`: `OrderDetailPage`
    - `addresses`: `AddressesPage`
    - `profile`: `ProfilePage`
    - `wishlist`: `WishlistPage`
  - Add `/order/success/:id` and `/checkout/success/:id`: `OrderSuccessPage`
  - Add `/unsubscribe`: `UnsubscribePage`

- [ ] **Step 3: Run client lint and build**
`npm run lint -w client; npm run build -w client`

- [ ] **Step 4: Commit**
```bash
git add client/src/routes/index.jsx
git commit -m "feat(routes): wire customer account portal, order success, and unsubscribe routes"
```

---

### Task 6: Role-Aware Navigation & Header Redesign

**Files:**
- Modify: `client/src/components/common/Header.jsx`

- [ ] **Step 1: Update desktop user dropdown menu**
Ensure user role is detected:
- If `super_admin` or `admin` -> "Admin Dashboard" (`/admin`)
- If `security` -> "Security Surveillance" (`/security`)
- If `sales` -> "Sales Hub" (`/sales`)
- Show "My Account" (`/account/profile`), "My Orders" (`/account/orders`), and "Wishlist" (`/wishlist`).

- [ ] **Step 2: Update mobile drawer menu**
Add user role badge and fast navigation links for mobile viewport.

- [ ] **Step 3: Run client lint**
`npm run lint -w client`

- [ ] **Step 4: Commit**
```bash
git add client/src/components/common/Header.jsx
git commit -m "feat(header): add dynamic role-aware dashboard links and account navigation"
```

---

### Task 7: Elevate Customer Account Portal & Order Tracking UI

**Files:**
- Modify: `client/src/features/account/components/AccountLayout.jsx`
- Modify: `client/src/features/account/pages/OrdersPage.jsx`
- Modify: `client/src/features/account/pages/OrderDetailPage.jsx`
- Modify: `client/src/features/account/pages/ProfilePage.jsx`

- [ ] **Step 1: Polish `AccountLayout.jsx`**
Style tabs with active pills (`#012D1D`), smooth pill badges, and clean breadcrumbs.

- [ ] **Step 2: Polish `OrdersPage.jsx` and `OrderDetailPage.jsx`**
Add status badges with color indicators (`Pending` in amber, `Shipped` in blue, `Delivered` in emerald, `Cancelled` in rose), tracking steps bar, and clean order items cards.

- [ ] **Step 3: Polish `ProfilePage.jsx`**
Enhance personal info cards, role badge (`Super Administrator`, `Customer`, etc.), and change password modal feedback.

- [ ] **Step 4: Commit**
```bash
git add client/src/features/account/
git commit -m "feat(account): polish customer account portal, order tracking, and profile ui"
```

---

### Task 8: Refine Checkout & Order Confirmation Flow

**Files:**
- Modify: `client/src/features/checkout/pages/CheckoutPage.jsx`
- Modify: `client/src/features/checkout/pages/OrderSuccessPage.jsx`

- [ ] **Step 1: Enhance `CheckoutPage.jsx` order placement**
When user is logged in, submit to `post('/orders', ...)` or fallback gracefully, and navigate to `/order/success/:orderId` passing order data.

- [ ] **Step 2: Upgrade `OrderSuccessPage.jsx` styling**
Add luxury brand aesthetics, copy-order-id button, animated confirmation badge, printable invoice button, and direct link to `/account/orders/:id`.

- [ ] **Step 3: Commit**
```bash
git add client/src/features/checkout/pages/CheckoutPage.jsx client/src/features/checkout/pages/OrderSuccessPage.jsx
git commit -m "feat(checkout): connect real order completion and upgrade order success receipt ui"
```

---

### Task 9: Storefront Visual Polish (Shoe 3D Card, Filter Pills & Cart Drawer)

**Files:**
- Modify: `client/src/features/landing/pages/LandingPage.jsx`
- Modify: `client/src/features/shop/pages/ShopPage.jsx`
- Modify: `client/src/features/cart/components/CartDrawer.jsx`

- [ ] **Step 1: Refine `LandingPage.jsx` and `ShopPage.jsx`**
Ensure product card hover elevations, luxury color palette tokens, responsive grid alignments, and filter pills work smoothly.

- [ ] **Step 2: Refine `CartDrawer.jsx`**
Ensure cart sliding drawer shows quantity selectors, order subtotal with free shipping progress bar, and single-click checkout.

- [ ] **Step 3: Run client lint and build**
`npm run lint -w client; npm run build -w client`

- [ ] **Step 4: Commit**
```bash
git add client/src/features/landing/ client/src/features/shop/ client/src/features/cart/
git commit -m "feat(ui): elevate storefront cards, filter pills, and cart drawer aesthetics"
```

---

### Task 10: Full Docker Stack Build, Live Testing & End-to-End Verification

**Files:**
- Test all Docker containers and endpoints

- [ ] **Step 1: Build Docker containers**
`docker compose build`

- [ ] **Step 2: Start container stack**
`docker compose up -d`

- [ ] **Step 3: Verify container health and logs**
`docker compose ps`
`docker compose logs --tail=30 server`

- [ ] **Step 4: Probe endpoints**
Check:
- `http://localhost:5717` (Frontend SPA)
- `http://localhost:5007/health` and `http://localhost:5007/api/v1/health` (Backend API)
- `localhost:27019` (MongoDB)

- [ ] **Step 5: Run linter and tests**
`npm run lint; npm run test -w server`

- [ ] **Step 6: Commit final deployment documentation and verifications**
```bash
git add README.md
git commit -m "chore(release): complete vps containerization and production ui upgrade"
```
