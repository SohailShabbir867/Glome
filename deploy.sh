#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

echo "Deploying GLOME..."

# 1. Pull Latest Code
echo "[1/6] Updating code from main..."
git fetch origin main
git reset --hard origin/main

# 2. Environment files
if [ ! -f ".env" ]; then
  echo "Generating initial production .env secrets..."
  ACCESS_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  REFRESH_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  MONGO_PASSWORD=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")
  cat > .env <<EOF
NODE_ENV=production
PORT=5007
CLIENT_URL=https://glome.deveolpersohail.online
APP_URL=https://glome.deveolpersohail.online
MONGO_ROOT_USER=glome_admin
MONGO_ROOT_PASSWORD=${MONGO_PASSWORD}
MONGO_URI=mongodb://glome_admin:${MONGO_PASSWORD}@127.0.0.1:27019/glome?authSource=admin
JWT_ACCESS_SECRET=${ACCESS_SECRET}
JWT_REFRESH_SECRET=${REFRESH_SECRET}
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_EXPIRES=7d
CRON_ENABLED=true
SMTP_HOST=
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
EMAIL_FROM="Glome <orders@glome.deveolpersohail.online>"
EOF
fi

# Keep server/.env in sync for direct node execution
mkdir -p server client
cp .env server/.env 2>/dev/null || true

# Check production environment variables early
set +e
source .env 2>/dev/null
set -e

if [ -z "${SMTP_HOST:-}" ] || [ -z "${SMTP_USER:-}" ] || [ -z "${SMTP_PASS:-}" ]; then
  echo "--------------------------------------------------------------------------------" >&2
  echo "ERROR: Production deployment halted. Missing SMTP configuration." >&2
  echo "Please edit .env and configure valid SMTP_HOST, SMTP_USER, and SMTP_PASS." >&2
  echo "--------------------------------------------------------------------------------" >&2
  exit 1
fi

if [ -z "${CLIENT_URL:-}" ] || [ -z "${APP_URL:-}" ]; then
  echo "ERROR: CLIENT_URL and APP_URL must be configured in .env." >&2
  exit 1
fi

if [ ! -f "client/.env" ]; then
  echo "VITE_API_URL=/api/v1" > client/.env
fi

# 3. MongoDB in Docker (Port 27019, bound to 127.0.0.1 with auth)
echo "[2/6] Checking MongoDB container..."
if ! docker ps --filter "name=glome-mongo" --filter "status=running" | grep -q glome-mongo; then
  MONGO_ROOT_USER="${MONGO_ROOT_USER:-glome_admin}" \
  MONGO_ROOT_PASSWORD="${MONGO_ROOT_PASSWORD}" \
  docker compose -f docker-compose.db.yml up -d mongo
fi

# 4. Install Dependencies
echo "[3/6] Installing dependencies..."
npm install --no-audit --loglevel=error

# 5. Build Frontend
echo "[4/6] Building frontend..."
npm run build -w client

# 6. Deploy frontend assets
echo "[5/6] Deploying frontend files to Nginx..."
WEB_ROOT="${WEB_ROOT:-/var/www/glome/html}"
if [ -d "$(dirname "$WEB_ROOT")" ] || [ -d "$WEB_ROOT" ]; then
  mkdir -p "$WEB_ROOT" 2>/dev/null || sudo mkdir -p "$WEB_ROOT"
  if ! cp -r client/dist/* "$WEB_ROOT/" 2>/dev/null; then
    sudo cp -r client/dist/* "$WEB_ROOT/"
    sudo chmod -R 755 "$WEB_ROOT" 2>/dev/null || true
  fi
fi

# 7. Reload PM2 & Nginx
echo "[6/6] Reloading PM2 and Nginx..."
mkdir -p logs server/uploads

if pm2 describe glome-server >/dev/null 2>&1; then
  pm2 reload ecosystem.config.cjs --update-env
else
  pm2 start ecosystem.config.cjs
fi
pm2 save >/dev/null 2>&1 || true

if command -v nginx >/dev/null 2>&1; then
  sudo nginx -t >/dev/null 2>&1 && (sudo systemctl reload nginx 2>/dev/null || systemctl reload nginx 2>/dev/null || true)
fi

echo "Deployment complete! Application is online."
