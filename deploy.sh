#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

echo "=== GLOME Production Deployment ==="

# 1. Check for updates from origin main
FORCE_FLAG=false
if [ "${1:-}" = "--force" ] || [ "${FORCE_DEPLOY:-false}" = "true" ]; then
  FORCE_FLAG=true
fi

echo "[1/6] Checking for updates from origin/main..."
git fetch origin main

LOCAL_COMMIT=$(git rev-parse HEAD 2>/dev/null || echo "initial")
REMOTE_COMMIT=$(git rev-parse origin/main 2>/dev/null || echo "origin_main")

if [ "$LOCAL_COMMIT" = "$REMOTE_COMMIT" ] && [ "$FORCE_FLAG" != "true" ]; then
  echo "Nothing committed to deploy. Local repository is already up to date with origin/main (${LOCAL_COMMIT:0:7})."
  echo "Use './deploy.sh --force' to force re-deployment."
  exit 0
fi

echo "Changes detected on main (${LOCAL_COMMIT:0:7}..${REMOTE_COMMIT:0:7})."
echo "Pulling latest code and deploying both frontend and backend..."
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

# Check production environment variables early
set +e
source .env 2>/dev/null
set -e

# Auto-default missing production configuration instead of halting
if [ -z "${CLIENT_URL:-}" ]; then
  export CLIENT_URL="https://glome.deveolpersohail.online"
  echo "CLIENT_URL=https://glome.deveolpersohail.online" >> .env
fi

# Extract single primary origin for email links (never comma-separated)
PRIMARY_CLIENT_URL="${CLIENT_URL%%,*}"
PRIMARY_CLIENT_URL="${PRIMARY_CLIENT_URL:-https://glome.deveolpersohail.online}"

if [ -z "${APP_URL:-}" ]; then
  export APP_URL="${PRIMARY_CLIENT_URL}"
else
  export APP_URL="${APP_URL%%,*}"
fi

# Ensure APP_URL in .env is clean and contains only the single primary domain
if grep -q "^APP_URL=" .env 2>/dev/null; then
  sed -i "s|^APP_URL=.*|APP_URL=${APP_URL}|" .env
else
  echo "APP_URL=${APP_URL}" >> .env
fi

if [ -f "server/.env" ]; then
  if grep -q "^APP_URL=" server/.env 2>/dev/null; then
    sed -i "s|^APP_URL=.*|APP_URL=${APP_URL}|" server/.env
  else
    echo "APP_URL=${APP_URL}" >> server/.env
  fi
fi


if [ -z "${MONGO_URI:-}" ]; then
  if [ -n "${MONGO_APP_PASSWORD:-}" ]; then
    export MONGO_URI="mongodb://${MONGO_APP_USER:-glome_app}:${MONGO_APP_PASSWORD}@127.0.0.1:27019/glome?authSource=glome"
  elif [ -n "${MONGO_ROOT_PASSWORD:-}" ]; then
    export MONGO_URI="mongodb://${MONGO_ROOT_USER:-glome_admin}:${MONGO_ROOT_PASSWORD}@127.0.0.1:27019/glome?authSource=admin"
  else
    MONGO_PASSWORD=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")
    export MONGO_ROOT_USER="${MONGO_ROOT_USER:-glome_admin}"
    export MONGO_ROOT_PASSWORD="${MONGO_PASSWORD}"
    export MONGO_APP_USER="${MONGO_APP_USER:-glome_app}"
    export MONGO_APP_PASSWORD="${MONGO_PASSWORD}"
    export MONGO_URI="mongodb://${MONGO_APP_USER}:${MONGO_PASSWORD}@127.0.0.1:27019/glome?authSource=glome"
    echo "MONGO_ROOT_USER=${MONGO_ROOT_USER}" >> .env
    echo "MONGO_ROOT_PASSWORD=${MONGO_PASSWORD}" >> .env
    echo "MONGO_APP_USER=${MONGO_APP_USER}" >> .env
    echo "MONGO_APP_PASSWORD=${MONGO_PASSWORD}" >> .env
  fi
  echo "MONGO_URI=${MONGO_URI}" >> .env
fi

if [ -z "${JWT_ACCESS_SECRET:-}" ]; then
  ACCESS_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  export JWT_ACCESS_SECRET="${ACCESS_SECRET}"
  echo "JWT_ACCESS_SECRET=${ACCESS_SECRET}" >> .env
fi

if [ -z "${JWT_REFRESH_SECRET:-}" ]; then
  REFRESH_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  export JWT_REFRESH_SECRET="${REFRESH_SECRET}"
  echo "JWT_REFRESH_SECRET=${REFRESH_SECRET}" >> .env
fi

# Re-sync server/.env with complete environment
cp .env server/.env 2>/dev/null || true

if [ -z "${SMTP_HOST:-}" ] || [ -z "${SMTP_USER:-}" ] || [ -z "${SMTP_PASS:-}" ]; then
  if [ "${ALLOW_SIMULATED_EMAIL:-false}" = "true" ]; then
    echo "--------------------------------------------------------------------------------"
    echo "NOTICE: Running with ALLOW_SIMULATED_EMAIL=true. Outbound emails will be logged."
    echo "--------------------------------------------------------------------------------"
  else
    echo "--------------------------------------------------------------------------------"
    echo "WARNING [INF-015]: Production SMTP is unconfigured in .env."
    echo "Transactional emails (password reset, order confirmation) will run in simulated mode."
    echo "To send live transactional emails, configure SMTP_HOST, SMTP_USER, and SMTP_PASS."
    echo "--------------------------------------------------------------------------------"
  fi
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

# Ensure glome_admin exists and provision least-privilege glome_app user (INF-006)
if docker ps --filter "name=glome-mongo" --filter "status=running" | grep -q glome-mongo; then
  docker exec glome-mongo mongosh admin --eval "
    try {
      db.createUser({ user: '${MONGO_ROOT_USER:-glome_admin}', pwd: '${MONGO_ROOT_PASSWORD}', roles: [{ role: 'root', db: 'admin' }] });
    } catch(e) {
      try {
        db.changeUserPassword('${MONGO_ROOT_USER:-glome_admin}', '${MONGO_ROOT_PASSWORD}');
      } catch(err) {}
    }
    const glomeDb = db.getSiblingDB('glome');
    try {
      glomeDb.createUser({ user: '${MONGO_APP_USER:-glome_app}', pwd: '${MONGO_APP_PASSWORD:-${MONGO_ROOT_PASSWORD}}', roles: [{ role: 'readWrite', db: 'glome' }, { role: 'dbAdmin', db: 'glome' }] });
    } catch(e) {
      try {
        glomeDb.changeUserPassword('${MONGO_APP_USER:-glome_app}', '${MONGO_APP_PASSWORD:-${MONGO_ROOT_PASSWORD}}');
      } catch(err) {}
    }
  " >/dev/null 2>&1 || true
fi

# 4. Install Dependencies
echo "[3/6] Installing dependencies..."
npm install --no-audit --loglevel=error

# 5. Deploy Backend Server Immediately (PM2)
# Deploying backend first ensures latest API endpoints and services are live without delay
echo "[4/6] Deploying backend server (PM2)..."
mkdir -p logs server/uploads

if pm2 describe glome-server >/dev/null 2>&1; then
  pm2 reload ecosystem.config.cjs --update-env
else
  pm2 start ecosystem.config.cjs
fi
pm2 save >/dev/null 2>&1 || true

# Ensure PM2 log rotation is active to prevent disk exhaustion (INF-008)
if command -v pm2 >/dev/null 2>&1; then
  if ! pm2 describe pm2-logrotate >/dev/null 2>&1; then
    echo "Installing pm2-logrotate module..."
    pm2 install pm2-logrotate >/dev/null 2>&1 || true
    pm2 set pm2-logrotate:max_size 20M >/dev/null 2>&1 || true
    pm2 set pm2-logrotate:retain 14 >/dev/null 2>&1 || true
    pm2 set pm2-logrotate:compress true >/dev/null 2>&1 || true
  fi
fi

chmod +x scripts/backup-db.sh 2>/dev/null || true

# Ensure production catalogue is seeded and active
echo "Verifying store catalogue..."
node server/src/seed/seed-catalogue.js || true

# 6. Build and Deploy Frontend
echo "[5/6] Building frontend..."
npm run build -w client

echo "[6/6] Deploying frontend assets to Nginx..."
WEB_ROOT="${WEB_ROOT:-/var/www/glome/html}"
if [ -d "$(dirname "$WEB_ROOT")" ] || [ -d "$WEB_ROOT" ]; then
  mkdir -p "$WEB_ROOT" 2>/dev/null || sudo mkdir -p "$WEB_ROOT"
  if ! cp -r client/dist/* "$WEB_ROOT/" 2>/dev/null; then
    sudo cp -r client/dist/* "$WEB_ROOT/"
    sudo chmod -R 755 "$WEB_ROOT" 2>/dev/null || true
  fi
fi

if command -v nginx >/dev/null 2>&1; then
  # Ensure Nginx proxies /api/, /uploads/, and /socket.io/ to port 5007
  if ! grep -rq "proxy_pass.*5007/api" /etc/nginx/ 2>/dev/null; then
    echo "Checking Nginx reverse proxy configuration for /api/ on port 5007..."
    CONF_FILE=""
    for f in /etc/nginx/sites-available/glome.conf /etc/nginx/sites-available/default /etc/nginx/conf.d/glome.conf; do
      if [ -f "$f" ]; then
        CONF_FILE="$f"
        break
      fi
    done
    if [ -z "$CONF_FILE" ]; then
      CONF_FILE=$(grep -l "glome.deveolpersohail.online" /etc/nginx/sites-enabled/* 2>/dev/null | head -n 1 || true)
    fi

    if [ -n "$CONF_FILE" ] && [ -f "$CONF_FILE" ]; then
      sudo cp "$CONF_FILE" "${CONF_FILE}.bak" 2>/dev/null || true
      sudo node -e "
const fs = require('fs');
const file = process.argv[1];
let content = fs.readFileSync(file, 'utf8');
if (!content.includes('location ^~ /api/') && !content.includes('location /api/')) {
  const snippet = \`
    # API Reverse Proxy -> PM2 Node.js Backend on port 5007
    location ^~ /api/ {
        proxy_pass http://127.0.0.1:5007/api/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \\\$http_upgrade;
        proxy_set_header Connection \"upgrade\";
        proxy_set_header Host \\\$host;
        proxy_set_header X-Real-IP \\\$remote_addr;
        proxy_set_header X-Forwarded-For \\\$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \\\$scheme;
        proxy_connect_timeout 60s;
        proxy_read_timeout 60s;
    }

    location ^~ /uploads/ {
        proxy_pass http://127.0.0.1:5007/uploads/;
        proxy_http_version 1.1;
        proxy_set_header Host \\\$host;
        proxy_set_header X-Real-IP \\\$remote_addr;
        proxy_set_header X-Forwarded-For \\\$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \\\$scheme;
    }

    location ^~ /socket.io/ {
        proxy_pass http://127.0.0.1:5007/socket.io/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \\\$http_upgrade;
        proxy_set_header Connection \"upgrade\";
        proxy_set_header Host \\\$host;
        proxy_set_header X-Real-IP \\\$remote_addr;
        proxy_set_header X-Forwarded-For \\\$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \\\$scheme;
        proxy_buffering off;
    }
\`;
  const lastBrace = content.lastIndexOf('}');
  if (lastBrace !== -1) {
    content = content.slice(0, lastBrace) + snippet + '\n' + content.slice(lastBrace);
    fs.writeFileSync(file, content);
    console.log('Injected API reverse proxy into ' + file);
  }
}
" "$CONF_FILE" 2>/dev/null || true

      if ! sudo nginx -t >/dev/null 2>&1; then
        echo "Nginx syntax test failed. Restoring backup..."
        sudo cp "${CONF_FILE}.bak" "$CONF_FILE" 2>/dev/null || true
      fi
    fi
  fi

  sudo nginx -t >/dev/null 2>&1 && (sudo systemctl reload nginx 2>/dev/null || systemctl reload nginx 2>/dev/null || true)
fi

echo "=============================================================================="
echo "Deployment complete! Both backend and frontend are online."
echo "Backend:  http://127.0.0.1:${PORT:-5007}"
echo "Frontend: ${CLIENT_URL:-https://glome.deveolpersohail.online}"
echo "=============================================================================="
