# GLOME — Luxury Footwear & Apparel Commerce Platform

GLOME is a full-stack commerce application for footwear, clothing and accessories, with customer and staff portals. Review the production backlog in `docs/production-readiness-backlog.md` before deploying.

---

---

## ⚡ Quick Deployment on VPS (One Command)

### Option 1: Automated Deployment Script (`PM2` + Host `Nginx` + `Docker` MongoDB)

This is the recommended setup when you want the **frontend hosted directly on the VPS Nginx**, the **backend managed via PM2**, and the **database containerized via Docker on port 27019**:

```bash
# 1. Make the script executable
chmod +x deploy.sh

# 2. Run the deployment script
./deploy.sh
```

**What `./deploy.sh` does:**
1. Fetches `origin/main` and compares it with the last commit that was successfully deployed (`.deploy/deployed-sha`).
2. **Nothing new on `main`? It exits 0 immediately — no install, no build, no restart, no downtime.**
3. Otherwise it fast-forwards the checkout, then deploys **only the parts that changed**:
   - `server/**` → backend: PM2 reload + `/health` probe (automatic rollback if the probe fails).
   - `client/**` → frontend: production build, published to `/var/www/glome/html` with an atomic directory swap.
   - `package.json` / `package-lock.json` → `npm ci`, then both stages.
   - Docs/tooling only → recorded in the deploy state, nothing is deployed.
4. Keeps `.env` at mode `600`, generates first-run secrets if `.env` is missing, starts MongoDB (port **`27019`**) only when it is not already running, adds `pm2-logrotate` once, ensures the nginx `/api/`, `/uploads/` and `/socket.io/` proxies exist, and records the commit in `.deploy/history.log`.

**Deploy flags:**

| Command | Behaviour |
| :--- | :--- |
| `./deploy.sh` | Pull `main` and deploy only what changed |
| `./deploy.sh --force` | Rebuild/redeploy every stage even with no new commits |
| `./deploy.sh --dry-run` | Print the deploy plan; change nothing |
| `./deploy.sh --backend-only` | API only (skip the client build) |
| `./deploy.sh --frontend-only` | Storefront only (skip the API reload) |

> The checkout is only ever fast-forwarded. If it has local commits, the script stops and asks for `--force` (which resets it), so a deploy cannot silently lose work.

---

### Option 2: 100% Docker Compose Stack (`deploy-docker.sh`)

If you prefer running all three services (Frontend Nginx, Backend Node, MongoDB) inside Docker containers:

```bash
chmod +x deploy-docker.sh
./deploy-docker.sh

# Or using npm:
npm run docker:up
```

---

## 🚀 Port Allocation Matrix (VPS Non-Colliding)

| Service | Host Port | Internal Container Port | Management | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend Client** | **`5717`** (or direct 80/443) | `80` | Host Nginx (or Docker) | React SPA, security headers, `/api/` reverse proxy |
| **Backend Server** | **`5007`** | `5000` | **PM2** (`glome-server`) | Express REST API, Socket.IO, cron automations |
| **Database** | **`27019`** | `27017` | **Docker** (`glome-mongo`) | MongoDB 7.0 with persistent volume `glome-mongo-data` |

---

### Step 1: Clone and Configure Environment

```bash
git clone <repository-url> glome
cd glome

# Copy Docker environment template
cp .env.docker.example .env
```

Review `.env` to verify your secrets:
```env
CLIENT_HOST_PORT=5717
SERVER_HOST_PORT=5007
MONGO_HOST_PORT=27019

JWT_ACCESS_SECRET=your_secure_access_secret_min_32_chars
JWT_REFRESH_SECRET=your_secure_refresh_secret_min_32_chars
```

---

### Step 2: Build & Start Containers

GLOME includes top-level npm orchestration scripts:

```bash
# Build production Docker images
npm run docker:build

# Launch all 3 services in the background (detached mode)
npm run docker:up

# Check container health status
docker compose ps
```

*Expected output: All 3 containers (`glome-client`, `glome-server`, `glome-mongo`) show `(healthy)`.*

---

### Step 3: Add Store Data

On initial container boot, the database automatically initializes:
- The initial Super Administrator account (configured via `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`).
- Default store settings and promotional coupons (`WELCOME10`).

Products and categories are not seeded at startup. Create them using the admin product editor; they are stored in MongoDB. Existing database records are not changed by this update.

For a disposable development database only, the following command creates demo products and history. Do not use it for production data:
```bash
npm run docker:seed
```

---

### Step 4: Host Nginx / Domain Configuration (Reverse Proxy)

Point your domain (e.g. `store.yourdomain.com`) to GLOME's frontend container port `5717`:

```nginx
server {
    server_name store.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:5717;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

SSL certificates can be easily provisioned with `certbot --nginx -d store.yourdomain.com`.

---

## 👥 Roles & Access Control

GLOME enforces strict role-based access control (RBAC) across storefront and operational portals:

| Role | Portal / Access Scope | Provisioning Method |
| :--- | :--- | :--- |
| **Super Admin** | Unrestricted store administration, settings, financial reports, team management (`/admin`) | Configured via `ADMIN_EMAIL` & `ADMIN_PASSWORD` in `.env`, or via `npm run create-admin` |
| **Security Officer** | CCTV camera matrix, live surveillance feeds, facility alerts (`/security`) | Created by Super Admin via `/admin/team` |
| **Sales Team** | Order management, quote processing, customer communications (`/sales`) | Created by Super Admin via `/admin/team` |
| **Customer** | Storefront, cart drawer, checkout, order tracking, address book (`/account`) | Self-registration via storefront `/register` |

> **Security Guardrail:** Production passwords and credentials must never be committed to documentation or source code. Initial Super Administrator provisioning requires setting `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` in your production `.env` file before initial deployment. Sales personnel are explicitly denied access to surveillance feeds and camera recordings. CCTV access is strictly restricted to `super_admin`, `admin`, and `security`.

---

## 🛠️ Verification & Health Checks

Verify your deployment with the following probes:

```bash
# Frontend Nginx SPA & Security Headers
curl -I http://localhost:5717

# Backend API Health Probe
curl http://localhost:5007/health
# Response: {"status":"ok","uptime":...}

# Detailed Database Health Check
curl http://localhost:5007/api/v1/health
# Response: {"success":true,"database":"connected",...}

# Run Full Test Suite (32 Unit & Integration Tests)
npm run test -w server
```

---

## 💻 Local Development (Without Docker)

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
copy server\.env.example server\.env
copy client\.env.example client\.env

# 3. Start development servers concurrently
npm run dev
# Frontend: http://localhost:5173
# Backend:  http://localhost:5000
```

