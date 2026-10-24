# VPS Production Containerization & Comprehensive UI/UX Upgrade Design

**Date:** 2026-10-24  
**Author:** Antigravity  
**Status:** In Review  
**Target Environment:** VPS Hosting with existing concurrent sites, requiring isolated port allocation and production-hardened containerization.

---

## 1. Executive Summary & Goals

The user intends to deploy Glome to a multi-tenant VPS that already hosts other active websites. To prevent port collisions and ensure zero-downtime, fully automated deployments, the architecture will:
1. **Containerization & Custom VPS Port Mapping:**
   - **Frontend (Client):** Containerized via Nginx Alpine, exposed on host port **`5717`** (mapped internally to 80).
   - **Backend (Server):** Node.js 20/22 production container, exposed on host port **`5007`** (mapped internally to 5000).
   - **Database (MongoDB):** Containerized MongoDB 7.0 with persistent volume, exposed on host port **`27019`** (mapped internally to 27017).
   - **Automatic Seeding:** Container startup triggers `bootstrap.js` and `seed.js` if the database is uninitialized, guaranteeing `shabbirsohail33@gmail.com` Super Administrator account, sample product catalog, categories, and demo staff exist immediately.
2. **Missing Routes & Customer Account Portal Integration:**
   - Wire customer account pages into the router (`/account/orders`, `/account/orders/:id`, `/account/addresses`, `/account/profile`, `/account/wishlist`).
   - Wire `/order/success/:id` and `/unsubscribe`.
3. **Role-Aware Navigation & Header Redesign:**
   - Redesign user dropdown and mobile drawer with explicit role-aware quick-actions:
     - Super Admin / Admin -> Direct link to `/admin`
     - Security Staff -> Direct link to `/security`
     - Sales Representative -> Direct link to `/sales`
     - Customer -> Direct links to `/account/orders`, `/account/profile`, `/account/wishlist`
4. **Storefront & Checkout UI Polish:**
   - Elevate brand visual aesthetic with rich luxury color palette (`#012D1D`, `#8E4E14`, `#FFAB69`, `#F7F4EF`, `#E8E2D9`).
   - Enhance product cards, category filter pills, interactive cart drawer, and checkout order confirmation feedback.
5. **Git Commit Cadence:**
   - Every discrete component change, config addition, or fix will be committed with clean semantic commit messages.

---

## 2. Container Architecture & Orchestration

### 2.1 Services & Port Allocation

```mermaid
graph TD
    subgraph "VPS Host Networking"
        HostBrowser["Client Browser / Reverse Proxy"] -->|":5717"| ClientContainer["glome-client (Nginx)"]
        HostBrowser -->|":5007"| ServerContainer["glome-server (Node.js)"]
        ClientContainer -->|"Internal Proxy: /api, /uploads"| ServerContainer
        ServerContainer -->|"Internal Network: mongo:27017"| MongoContainer["glome-mongo (Mongo 7.0)"]
        ExtAdmin["DB GUI / Host Inspection"] -.->|":27019"| MongoContainer
    end

    subgraph "Volumes & Persistence"
        MongoVol[("glome-mongo-data")] --> MongoContainer
        UploadsVol[("glome-uploads")] --> ServerContainer
    end
```

### 2.2 Docker Specifications

#### A. Backend Dockerfile (`server/Dockerfile`)
- Base image: `node:20-alpine`.
- Non-root user `node` for security compliance.
- Installs production dependencies and uses `dumb-init` or direct Node execution with clean signal trapping (`SIGTERM`, `SIGINT`).
- Healthcheck: polls `http://localhost:5000/api/v1/health` with `wget -qO- || exit 1`.
- Startup script runs `node src/bootstrap.js` / startup routines to ensure defaults exist.

#### B. Frontend Dockerfile (`client/Dockerfile`)
- Multi-stage build:
  - Stage 1 (Builder): `node:20-alpine`, runs `npm run build` with `VITE_API_URL=/api/v1`.
  - Stage 2 (Runner): `nginx:alpine`, copies `dist/` into `/usr/share/nginx/html`.
  - Custom `nginx.conf`:
    - SPA fallback: `try_files $uri $uri/ /index.html;`
    - Reverse proxy `/api/` -> `http://server:5000/api/`
    - Reverse proxy `/uploads/` -> `http://server:5000/uploads/`
    - Security headers (X-Frame-Options, X-Content-Type-Options, Referrer-Policy).
    - Gzip compression for CSS, JS, SVG, and JSON.

#### C. Docker Compose (`docker-compose.yml`)
```yaml
services:
  mongo:
    image: mongo:7.0
    container_name: glome-mongo
    restart: unless-stopped
    ports:
      - "${MONGO_HOST_PORT:-27019}:27017"
    volumes:
      - mongo-data:/data/db
    networks:
      - glome-network
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      timeout: 5s
      retries: 5

  server:
    build:
      context: ./server
      dockerfile: Dockerfile
    container_name: glome-server
    restart: unless-stopped
    ports:
      - "${SERVER_HOST_PORT:-5007}:5000"
    environment:
      - NODE_ENV=production
      - PORT=5000
      - CLIENT_URL=http://localhost:5717
      - MONGO_URI=mongodb://mongo:27017/glome
      - JWT_ACCESS_SECRET=${JWT_ACCESS_SECRET:-glome_prod_access_secret_super_secure_32_chars}
      - JWT_REFRESH_SECRET=${JWT_REFRESH_SECRET:-glome_prod_refresh_secret_super_secure_32_chars}
      - JWT_ACCESS_EXPIRES=15m
      - JWT_REFRESH_EXPIRES=7d
      - CRON_ENABLED=true
    volumes:
      - server-uploads:/app/uploads
    depends_on:
      mongo:
        condition: service_healthy
    networks:
      - glome-network

  client:
    build:
      context: ./client
      dockerfile: Dockerfile
    container_name: glome-client
    restart: unless-stopped
    ports:
      - "${CLIENT_HOST_PORT:-5717}:80"
    depends_on:
      - server
    networks:
      - glome-network

volumes:
  mongo-data:
  server-uploads:

networks:
  glome-network:
    driver: bridge
```

---

## 3. Application Fixes & Production Enhancements

### 3.1 Server Enhancements
- **Top-Level Health Check Endpoint:**
  - Add `/health` in `server/src/app.js` prior to rate limiters so load balancers, container healthchecks, and uptime monitors can verify vitality without incurring rate limits.
- **Dynamic CORS Origin Parsing:**
  - Support multiple origins or regex matching in `server/src/app.js` to allow seamless requests from port `5717`, `5173`, custom VPS domain, and `localhost`.
- **Seeding in Docker Entrypoint:**
  - In `server/src/bootstrap.js`, ensure that if the database is empty, seed demo products and super admin credentials.

### 3.2 Client Routing & Account Layout Fixes
- **Integrate Missing Routes in `client/src/routes/index.jsx`:**
  - Mount `<AccountLayout />` under `/account` containing:
    - `/account` / `/account/orders` -> `OrdersPage`
    - `/account/orders/:id` -> `OrderDetailPage`
    - `/account/wishlist` -> `WishlistPage`
    - `/account/addresses` -> `AddressesPage`
    - `/account/profile` -> `ProfilePage`
  - Mount `/order/success/:id` and `/checkout/success/:id` -> `OrderSuccessPage`
  - Mount `/unsubscribe` -> `UnsubscribePage`
- **Role-Aware Header & User Dropdown:**
  - Update `Header.jsx` to dynamically render user roles:
    - `super_admin` / `admin` -> "Admin Dashboard" (`/admin`)
    - `security` -> "Security Surveillance" (`/security`)
    - `sales` -> "Sales Hub" (`/sales`)
    - All users -> "My Account" (`/account/profile`) & "My Orders" (`/account/orders`)
    - Logout button clears credentials cleanly and redirects safely.

### 3.3 UI/UX Polish
- **Color Harmony:** Ensure rich dark green (`#012D1D`), leather bronze (`#8E4E14`), warm peach accent (`#FFAB69`), and clean cream (`#F7F4EF`) are utilized consistently across cards, modals, buttons, and navigation elements.
- **Account Pages:** Ensure responsive layout on mobile, clean order status pills (`Pending`, `Paid`, `Shipped`, `Delivered`), and clean address creation/editing modal.
- **Order Confirmation Flow:** When checkout completes, navigate to `/order/success/:id` with real tracking link and receipt summary.

---

## 4. Verification & Testing Plan

1. **Automated Verification:**
   - Lint check: `npm run lint` across workspaces.
   - Server automated tests: `npm run test -w server` (32 tests passing).
   - Client production build: `npm run build -w client` (Vite bundling verification).
2. **Docker Build & Runtime Verification:**
   - Build containers: `docker compose build`.
   - Start stack: `docker compose up -d`.
   - Verify health of `glome-mongo`, `glome-server`, and `glome-client`.
   - Verify endpoints:
     - `http://localhost:5717` (Frontend responds with 200 OK and renders Glome storefront).
     - `http://localhost:5007/api/v1/health` (Backend responds with `status: 200`, `database: "connected"`).
     - `localhost:27019` accepts MongoDB connection.
3. **Commit Cadence:**
   - Distinct git commit after each task.
