#!/usr/bin/env bash
# ==============================================================================
# GLOME Full Docker Stack Deployment Script
# Architecture:
#   - Frontend: Nginx Alpine container on host port 5717
#   - Backend:  Node.js container on host port 5007
#   - Database: MongoDB 7.0 container on host port 27019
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
log_error()   { echo -e "${RED}[ERROR]${RESET} ${BOLD}$*${RESET}" >&2; }

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

echo -e "${BOLD}==============================================================================${RESET}"
echo -e "${BOLD}             GLOME Full Docker Compose Stack Deployment                       ${RESET}"
echo -e "${BOLD}==============================================================================${RESET}"

# 1. Check for updates from origin main
FORCE_FLAG=false
if [ "${1:-}" = "--force" ] || [ "${FORCE_DEPLOY:-false}" = "true" ]; then
  FORCE_FLAG=true
fi

log_info "Checking for updates from origin/main..."
git fetch origin main

LOCAL_COMMIT=$(git rev-parse HEAD 2>/dev/null || echo "initial")
REMOTE_COMMIT=$(git rev-parse origin/main 2>/dev/null || echo "origin_main")

if [ "$LOCAL_COMMIT" = "$REMOTE_COMMIT" ] && [ "$FORCE_FLAG" != "true" ]; then
  log_info "Nothing committed to deploy. Local repository is already up to date with origin/main (${LOCAL_COMMIT:0:7})."
  log_info "Use './deploy-docker.sh --force' to force re-deployment."
  exit 0
fi

log_info "Changes detected on main (${LOCAL_COMMIT:0:7}..${REMOTE_COMMIT:0:7}). Updating repository..."
git reset --hard origin/main
log_success "Repository updated to ${REMOTE_COMMIT:0:7}."

# 2. Setup .env
if [ ! -f ".env" ]; then
  log_info "Creating .env from .env.docker.example with generated secrets..."
  cp .env.docker.example .env
  ACCESS_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  REFRESH_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  MONGO_PASSWORD=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")

  sed -i "s|^JWT_ACCESS_SECRET=.*|JWT_ACCESS_SECRET=${ACCESS_SECRET}|" .env
  sed -i "s|^JWT_REFRESH_SECRET=.*|JWT_REFRESH_SECRET=${REFRESH_SECRET}|" .env
  sed -i "s|^MONGO_ROOT_PASSWORD=.*|MONGO_ROOT_PASSWORD=${MONGO_PASSWORD}|" .env
  log_success "Generated unique cryptographic secrets for JWT and MongoDB."
fi

# 3. Validate production requirements early
set +e
source .env 2>/dev/null
set -e

if [ -z "${MONGO_ROOT_PASSWORD:-}" ]; then
  log_error "MONGO_ROOT_PASSWORD is empty in .env. Compose will fail without it."
  exit 1
fi

if [ -z "${CLIENT_URL:-}" ] || [ -z "${APP_URL:-}" ]; then
  log_error "CLIENT_URL and APP_URL must be configured in .env."
  exit 1
fi

if [ -z "${SMTP_HOST:-}" ] || [ -z "${SMTP_USER:-}" ] || [ -z "${SMTP_PASS:-}" ]; then
  log_error "Production requires valid SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) in .env."
  exit 1
fi

# 3. Build & Launch Containers
log_info "Building container images..."
docker compose build

log_info "Starting containers in detached mode..."
docker compose up -d

# 4. Check Health Status
log_info "Waiting for container health checks..."
sleep 5
docker compose ps

# Ensure catalogue is seeded and active
log_info "Verifying catalogue in server container..."
docker compose exec -T server node src/seed/seed-catalogue.js || true

# 5. Verify Health Probes
log_info "Probing backend on port 5007..."
curl -s http://127.0.0.1:5007/api/v1/health || log_warn "Health probe pending"

echo -e "\n${GREEN}${BOLD}Docker stack deployment complete!${RESET}"
echo -e "Frontend: http://127.0.0.1:5717"
echo -e "Backend:  http://127.0.0.1:5007"
echo -e "Mongo:    127.0.0.1:27019\n"
