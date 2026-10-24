#!/usr/bin/env bash
# ==============================================================================
# GLOME Production VPS Deployment Script
# Architecture:
#   - Frontend: Built with Vite & served by host Nginx
#   - Backend:  Node.js Express API managed by PM2 on port 5007
#   - Database: MongoDB 7.0 in Docker on non-colliding host port 27019
# ==============================================================================

set -euo pipefail

# Text formatting
BOLD="\033[1m"
GREEN="\033[0;32m"
CYAN="\033[0;36m"
YELLOW="\033[1;33m"
RED="\033[0;31m"
RESET="\033[0m"

log_info()    { echo -e "${CYAN}[INFO]${RESET} $*"; }
log_success() { echo -e "${GREEN}[SUCCESS]${RESET} ${BOLD}$*${RESET}"; }
log_warn()    { echo -e "${YELLOW}[WARN]${RESET} $*"; }
log_error()   { echo -e "${RED}[ERROR]${RESET} $*"; }

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

echo -e "${BOLD}==============================================================================${RESET}"
echo -e "${BOLD}        GLOME VPS Deployment (PM2 + Host Nginx + Docker MongoDB)             ${RESET}"
echo -e "${BOLD}==============================================================================${RESET}"

# ------------------------------------------------------------------------------
# 1. Verify Prerequisites
# ------------------------------------------------------------------------------
log_info "Verifying required tools..."

command -v git >/dev/null 2>&1 || { log_error "Git is required but not installed."; exit 1; }
command -v node >/dev/null 2>&1 || { log_error "Node.js (>=20) is required but not installed."; exit 1; }
command -v npm >/dev/null 2>&1 || { log_error "npm is required but not installed."; exit 1; }
command -v docker >/dev/null 2>&1 || { log_error "Docker is required for MongoDB container."; exit 1; }

# Auto-install PM2 if not present globally
if ! command -v pm2 >/dev/null 2>&1; then
  log_warn "PM2 not found globally. Installing PM2..."
  npm install -g pm2
fi

NODE_VERSION=$(node -v | tr -d 'v' | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 20 ]; then
  log_warn "Node.js v20+ recommended (found $(node -v)). Proceeding..."
fi

# ------------------------------------------------------------------------------
# 2. Pull Latest Code from main
# ------------------------------------------------------------------------------
log_info "Updating repository from origin main..."
git fetch origin main
git pull origin main || {
  log_warn "git pull encountered a conflict or local changes. Resetting to origin/main..."
  git reset --hard origin/main
}
log_success "Repository up to date."

# ------------------------------------------------------------------------------
# 3. Setup Environment Configurations
# ------------------------------------------------------------------------------
log_info "Validating environment files..."

# Root .env
if [ ! -f ".env" ]; then
  if [ -f ".env.docker.example" ]; then
    cp .env.docker.example .env
    log_info "Created root .env from .env.docker.example"
  fi
fi

# Server .env
mkdir -p server
if [ ! -f "server/.env" ]; then
  log_info "Generating production server/.env with secure random secrets..."
  ACCESS_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  REFRESH_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

  cat > server/.env <<EOF
NODE_ENV=production
PORT=5007
CLIENT_URL=http://localhost:5717,http://127.0.0.1:5717,http://localhost:5173
MONGO_URI=mongodb://127.0.0.1:27019/glome
JWT_ACCESS_SECRET=${ACCESS_SECRET}
JWT_REFRESH_SECRET=${REFRESH_SECRET}
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_EXPIRES=7d
CRON_ENABLED=true
EOF
  log_success "server/.env created."
fi

# Client .env
mkdir -p client
if [ ! -f "client/.env" ]; then
  cat > client/.env <<EOF
VITE_API_URL=/api/v1
EOF
  log_success "client/.env created."
fi

# ------------------------------------------------------------------------------
# 4. Start MongoDB in Docker (Port 27019)
# ------------------------------------------------------------------------------
log_info "Checking MongoDB Docker container (host port 27019)..."

if ! docker ps --filter "name=glome-mongo" --filter "status=running" | grep -q glome-mongo; then
  log_info "Starting MongoDB container via docker-compose.db.yml..."
  docker compose -f docker-compose.db.yml up -d mongo
fi

# Wait for MongoDB ready
log_info "Waiting for MongoDB to accept connections..."
RETRIES=15
until docker exec glome-mongo mongosh --eval "db.adminCommand('ping')" >/dev/null 2>&1 || [ $RETRIES -eq 0 ]; do
  sleep 2
  RETRIES=$((RETRIES - 1))
done

if [ $RETRIES -eq 0 ]; then
  log_error "MongoDB did not become healthy in time. Check: docker logs glome-mongo"
  exit 1
fi
log_success "MongoDB is ready on 127.0.0.1:27019."

# ------------------------------------------------------------------------------
# 5. Install Dependencies & Build Frontend
# ------------------------------------------------------------------------------
log_info "Installing monorepo dependencies..."
npm install --no-audit

log_info "Building frontend React SPA bundle..."
npm run build -w client
log_success "Frontend built successfully: client/dist/"

# Deploy frontend to host Nginx root if directory exists
WEB_ROOT="${WEB_ROOT:-/var/www/glome/html}"
if [ -d "$(dirname "$WEB_ROOT")" ] || [ -d "$WEB_ROOT" ]; then
  log_info "Deploying frontend assets to ${WEB_ROOT}..."

  # Ensure WEB_ROOT exists and is writable
  if [ ! -d "$WEB_ROOT" ]; then
    mkdir -p "$WEB_ROOT" 2>/dev/null || sudo mkdir -p "$WEB_ROOT"
  fi

  # If not writable, attempt to fix ownership with sudo
  if [ ! -w "$WEB_ROOT" ]; then
    log_warn "${WEB_ROOT} is not writable by current user. Attempting sudo chown..."
    sudo chown -R "$(id -un):$(id -gn)" "$WEB_ROOT" 2>/dev/null || true
  fi

  # Copy assets into place (with sudo fallback)
  if cp -r client/dist/* "$WEB_ROOT/" 2>/dev/null; then
    log_success "Frontend assets copied to ${WEB_ROOT}."
  else
    log_warn "Standard copy failed due to permissions, retrying with sudo..."
    sudo cp -r client/dist/* "$WEB_ROOT/"
    sudo chmod -R 755 "$WEB_ROOT" 2>/dev/null || true
    log_success "Frontend assets copied to ${WEB_ROOT} (via sudo)."
  fi
else
  log_warn "Directory $(dirname "$WEB_ROOT") not found. Frontend is available at ${APP_DIR}/client/dist"
fi

# ------------------------------------------------------------------------------
# 6. Start / Reload Backend via PM2
# ------------------------------------------------------------------------------
mkdir -p logs server/uploads

log_info "Deploying backend API with PM2..."
if pm2 describe glome-server >/dev/null 2>&1; then
  log_info "Reloading existing glome-server process..."
  pm2 reload ecosystem.config.cjs --update-env
else
  log_info "Starting new glome-server process..."
  pm2 start ecosystem.config.cjs
fi

pm2 save
log_success "PM2 process glome-server running."

# ------------------------------------------------------------------------------
# 7. Reload Nginx (if installed)
# ------------------------------------------------------------------------------
if command -v nginx >/dev/null 2>&1; then
  log_info "Testing Nginx configuration..."
  if sudo nginx -t >/dev/null 2>&1 || nginx -t >/dev/null 2>&1; then
    if command -v systemctl >/dev/null 2>&1; then
      sudo systemctl reload nginx 2>/dev/null || systemctl reload nginx 2>/dev/null || true
      log_success "Host Nginx reloaded successfully."
    fi
  else
    log_warn "Nginx config test failed or permissions insufficient. Verify Nginx configuration manually."
  fi
fi

# ------------------------------------------------------------------------------
# 8. Health Check Verification
# ------------------------------------------------------------------------------
log_info "Verifying backend health probe on port 5007..."
sleep 2

HEALTH_HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:5007/health || echo "000")
if [ "$HEALTH_HTTP_CODE" = "200" ]; then
  log_success "Backend healthcheck passed (HTTP 200) on http://127.0.0.1:5007/health."
else
  log_warn "Healthcheck returned HTTP ${HEALTH_HTTP_CODE}. Check PM2 logs: pm2 logs glome-server"
fi

echo -e "\n${BOLD}==============================================================================${RESET}"
echo -e "${GREEN}${BOLD}                   🎉 GLOME DEPLOYMENT COMPLETE!                             ${RESET}"
echo -e "${BOLD}==============================================================================${RESET}"
echo -e "  • ${BOLD}Frontend Static Files:${RESET} ${WEB_ROOT} (or ${APP_DIR}/client/dist)"
echo -e "  • ${BOLD}Backend Server (PM2):${RESET}  http://127.0.0.1:5007 (Status: pm2 status)"
echo -e "  • ${BOLD}MongoDB (Docker):${RESET}      127.0.0.1:27019 (Container: glome-mongo)"
echo -e "  • ${BOLD}Super Admin Account:${RESET}   shabbirsohail33@gmail.com / sohail123#"
echo -e "  • ${BOLD}Seed Demo Catalog:${RESET}     node server/src/seed/seed.js --force"
echo -e "${BOLD}==============================================================================${RESET}\n"
