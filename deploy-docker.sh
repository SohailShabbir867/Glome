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
RESET="\033[0m"

log_info()    { echo -e "${CYAN}[INFO]${RESET} $*"; }
log_success() { echo -e "${GREEN}[SUCCESS]${RESET} ${BOLD}$*${RESET}"; }
log_warn()    { echo -e "${YELLOW}[WARN]${RESET} $*"; }

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

echo -e "${BOLD}==============================================================================${RESET}"
echo -e "${BOLD}             GLOME Full Docker Compose Stack Deployment                       ${RESET}"
echo -e "${BOLD}==============================================================================${RESET}"

# 1. Pull latest code
log_info "Updating repository from origin main..."
git fetch origin main
git pull origin main || git reset --hard origin/main
log_success "Repository up to date."

# 2. Setup .env
if [ ! -f ".env" ]; then
  cp .env.docker.example .env
  log_info "Created .env from .env.docker.example"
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

# 5. Verify Health Probes
log_info "Probing backend on port 5007..."
curl -s http://127.0.0.1:5007/health || log_warn "Health probe pending"

echo -e "\n${GREEN}${BOLD}Docker stack deployment complete!${RESET}"
echo -e "Frontend: http://127.0.0.1:5717"
echo -e "Backend:  http://127.0.0.1:5007"
echo -e "Mongo:    127.0.0.1:27019\n"
