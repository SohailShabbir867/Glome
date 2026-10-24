# GLOME — Luxury Footwear & Apparel Commerce Platform

GLOME is a production-grade, full-stack commerce ecosystem (Shoes, Luxury Footwear, and Apparel) featuring classical aesthetics, real-time analytics, dedicated staff portals, and isolated surveillance subsystems.

---

## 🚀 VPS Production Deployment (Dockerized)

GLOME is pre-configured with non-colliding host ports designed specifically for deployment on VPS servers hosting existing web applications.

### Port Allocation Matrix

| Service | Host Port | Internal Container Port | Description |
| :--- | :--- | :--- | :--- |
| **Frontend Client (Nginx)** | **`5717`** | `80` | Production React SPA, security headers, reverse proxy to API |
| **Backend Server (Node.js)** | **`5007`** | `5000` | Express REST API, Socket.IO, scheduled automations |
| **Database (MongoDB 7.0)** | **`27019`** | `27017` | Persistent named volume (`glome-mongo-data`) |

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

### Step 3: Seed Demo Catalog & Store Data

On initial container boot, the database automatically creates:
- The Super Administrator account (`shabbirsohail33@gmail.com`).
- Default store settings and promotional coupons (`WELCOME10`).

To seed the full catalog of 24 products, color swatches, stock movements, and customer history:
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

## 👥 Default Accounts & Roles

| Role | Email | Password | Access Rights |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `shabbirsohail33@gmail.com` | `sohail123#` | Unrestricted full store ownership, admin, settings, CCTV surveillance |
| **Security Officer** | `security@glome.com` | `Security@123` | CCTV camera matrix, live feeds, PTZ controls (`/security`) |
| **Sales Team** | `sales@glome.com` | `Sales@12345` | Sales dashboard, order confirmation, customer dispatch (`/sales`) |
| **Customer** | `customer@glome.com` | `Customer@123` | Storefront, cart drawer, checkout, account portal (`/account`) |

> **Security Guardrail:** Sales personnel are explicitly denied access to surveillance feeds and camera recordings. CCTV access is strictly restricted to `super_admin`, `admin`, and `security`.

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

