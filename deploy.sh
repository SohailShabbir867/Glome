#!/usr/bin/env bash
# ==============================================================================
# GLOME production deployer (VPS: PM2 API + host nginx + Docker MongoDB).
#
#   ./deploy.sh                  pull origin/main and deploy ONLY what changed
#   ./deploy.sh --force          redeploy everything, even with no new commits
#   ./deploy.sh --dry-run        print the deploy plan; change nothing
#   ./deploy.sh --backend-only   deploy the API only (skip the client build)
#   ./deploy.sh --frontend-only  deploy the storefront only (skip the API reload)
#   ./deploy.sh --help
#
# How "only what changed" works:
#   The commit of the last SUCCESSFUL deploy is stored in .deploy/deployed-sha.
#   The script fetches origin/main, diffs that commit against origin/main and
#   sorts the changed paths into backend (server/), frontend (client/),
#   dependency (package*.json) and config changes. Only those stages run.
#   With no new commits it prints "Nothing to deploy" and exits 0 without
#   installing, building, reloading or touching the live site.
#
# Exit codes: 0 = deployed, or nothing to deploy. 1 = failure (not recorded,
# so the next run retries from the same commit).
# ==============================================================================
set -Eeuo pipefail

if [ -z "${BASH_VERSION:-}" ]; then
  printf 'Run this script with bash:  bash deploy.sh\n' >&2
  exit 1
fi

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

BRANCH="${BRANCH:-main}"
REMOTE="${REMOTE:-origin}"
STATE_DIR="$APP_DIR/.deploy"
DEPLOYED_FILE="$STATE_DIR/deployed-sha"
HISTORY_FILE="$STATE_DIR/history.log"

FORCE=0
DRY_RUN=0
ONLY_BACKEND=0
ONLY_FRONTEND=0

usage() {
  cat <<'EOF'
GLOME production deployer — pulls origin/main and deploys only the changes.

  ./deploy.sh                  fetch main, deploy only the parts that changed
  ./deploy.sh --force          redeploy every stage, even with no new commits
  ./deploy.sh --dry-run        show the deploy plan and exit without changing anything
  ./deploy.sh --backend-only   API only (no client build)
  ./deploy.sh --frontend-only  storefront only (no API reload)
  ./deploy.sh --help           this help

The last successfully deployed commit is kept in .deploy/deployed-sha.
When origin/main has no new commits the script exits 0 and deploys nothing.
EOF
}

for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    --dry-run) DRY_RUN=1 ;;
    --backend-only) ONLY_BACKEND=1 ;;
    --frontend-only) ONLY_FRONTEND=1 ;;
    -h | --help) usage; exit 0 ;;
    *)
      printf 'Unknown option: %s\n\n' "$arg" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [ "$ONLY_BACKEND" -eq 1 ] && [ "$ONLY_FRONTEND" -eq 1 ]; then
  printf 'Use either --backend-only or --frontend-only, not both.\n' >&2
  exit 1
fi

if [ -t 1 ]; then
  BOLD=$'\033[1m'; DIM=$'\033[2m'; GREEN=$'\033[0;32m'; YELLOW=$'\033[1;33m'; RED=$'\033[1;31m'; OFF=$'\033[0m'
else
  BOLD=''; DIM=''; GREEN=''; YELLOW=''; RED=''; OFF=''
fi
say() { printf '\n%s==> %s%s\n' "$BOLD" "$*" "$OFF"; }
ok() { printf '    %s%s%s\n' "$GREEN" "$*" "$OFF"; }
info() { printf '    %s\n' "$*"; }
warn() { printf '%sWARN: %s%s\n' "$YELLOW" "$*" "$OFF"; }
die() {
  printf '\n%sERROR: %s%s\n' "$RED" "$*" "$OFF" >&2
  exit 1
}
trap 'printf "\n%sDeploy aborted at line %s. This commit was NOT recorded, so the next run retries it.%s\n" "$RED" "$LINENO" "$OFF" >&2' ERR

# ------------------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------------------
# Read one value from .env without executing the file as shell code.
env_get() {
  local value
  value="$(grep -E "^[[:space:]]*$1=" .env 2>/dev/null | tail -n 1 | cut -d= -f2- || true)"
  value="${value%$'\r'}"
  value="${value%\"}"; value="${value#\"}"
  value="${value%\'}"; value="${value#\'}"
  printf '%s' "$value"
}

# Set (replace or append) one value in .env. Never source/execute .env.
env_set() {
  local key="$1" value="$2" tmp
  tmp="$(mktemp)"
  KEY="$key" VALUE="$value" awk '
    BEGIN { k = ENVIRON["KEY"]; v = ENVIRON["VALUE"]; done = 0 }
    $0 ~ "^[[:space:]]*" k "=" { if (!done) { print k "=" v; done = 1 } next }
    { print }
    END { if (!done) print k "=" v }
  ' .env > "$tmp"
  mv "$tmp" .env
  chmod 600 .env 2>/dev/null || true
}

random_hex() {
  node -e "console.log(require('crypto').randomBytes(${1:-32}).toString('hex'))"
}

record_deploy() {
  mkdir -p "$STATE_DIR"
  printf '%s\n' "$1" > "$DEPLOYED_FILE"
  printf '%s  %s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" "$2" >> "$HISTORY_FILE"
  chmod 644 "$DEPLOYED_FILE" "$HISTORY_FILE" 2>/dev/null || true
}

worktree_is_dirty() {
  [ -n "$(git status --porcelain --untracked-files=no)" ]
}

# Bring the checkout to origin/main (fast-forward only unless --force resets).
sync_checkout() {
  if worktree_is_dirty; then
    warn "Tracked files in $APP_DIR were edited on this server:"
    git status --short | sed 's/^/      /'
    if [ "$FORCE" -eq 1 ]; then
      warn "--force: discarding those local edits."
      git reset --hard --quiet HEAD
    else
      die "Commit or stash those edits first (or re-run with --force to discard them)."
    fi
  fi

  local head_sha
  head_sha="$(git rev-parse HEAD)"
  [ "$head_sha" = "$remote_sha" ] && return 0

  if git merge-base --is-ancestor "$head_sha" "$remote_sha" 2>/dev/null; then
    say "Updating the checkout to ${remote_sha:0:7}"
    git merge --ff-only --quiet "$remote_sha" \
      || die "git merge --ff-only failed. Fix the checkout by hand and run the script again."
  elif [ "$FORCE" -eq 1 ]; then
    warn "--force: resetting the checkout to $REMOTE/$BRANCH (local commits are discarded)."
    git reset --hard --quiet "$remote_sha"
  else
    die "This checkout has commits that are not on $REMOTE/$BRANCH, so it cannot be fast-forwarded. Re-run with --force to reset it."
  fi
}

# Publish client/dist to the nginx web root with a near-atomic directory swap,
# so visitors never see a half-copied bundle (old and new files mixed).
publish_frontend() {
  local src="$APP_DIR/client/dist"
  local web_root="${WEB_ROOT:-/var/www/glome/html}"
  local parent new_dir prev_dir
  local -a SUDO=()

  [ -f "$src/index.html" ] || die "The client build did not produce $src/index.html."
  parent="$(dirname "$web_root")"
  if [ ! -w "$parent" ]; then
    SUDO=(sudo)
  fi

  new_dir="${web_root}.new.$$"
  prev_dir="${web_root}.previous.$$"

  say "Publishing frontend to $web_root"
  "${SUDO[@]}" rm -rf "$new_dir" "$prev_dir"
  "${SUDO[@]}" mkdir -p "$new_dir"
  "${SUDO[@]}" cp -a "$src/." "$new_dir/"

  if [ -e "$web_root" ]; then
    "${SUDO[@]}" mv "$web_root" "$prev_dir"
  fi
  if ! "${SUDO[@]}" mv "$new_dir" "$web_root"; then
    # Put the previous bundle back so the storefront is never left missing.
    if [ -e "$prev_dir" ]; then
      "${SUDO[@]}" mv "$prev_dir" "$web_root" || true
    fi
    die "Could not publish the new frontend build to $web_root."
  fi
  # User uploads may live next to the SPA bundle; carry them over untouched.
  if [ -e "$prev_dir/uploads" ] && [ ! -e "$web_root/uploads" ]; then
    "${SUDO[@]}" mv "$prev_dir/uploads" "$web_root/uploads" 2>/dev/null || true
  fi
  "${SUDO[@]}" chmod -R a+rX "$web_root" 2>/dev/null || true
  "${SUDO[@]}" rm -rf "$prev_dir" 2>/dev/null || true
  ok "Frontend published ($(find "$web_root" -type f 2>/dev/null | wc -l | tr -d ' ') files)."
}

# ------------------------------------------------------------------------------
# 0. Preconditions and lock
# ------------------------------------------------------------------------------
if [ ! -f "$APP_DIR/package.json" ]; then
  die "$APP_DIR does not look like the GLOME repository (package.json is missing)."
fi

for tool in git node npm; do
  command -v "$tool" > /dev/null 2>&1 || die "'$tool' is not installed."
done
node_major="$(node -p 'process.versions.node.split(".")[0]')"
[ "$node_major" -ge 20 ] || die "Node 20 or newer is required (detected $(node -v))."

mkdir -p "$STATE_DIR"
touch "$STATE_DIR/deploy.lock" 2>/dev/null \
  || die "Cannot write to $STATE_DIR. Fix the permissions on $STATE_DIR and try again."
if command -v flock > /dev/null 2>&1; then
  exec 9> "$STATE_DIR/deploy.lock"
  flock -n 9 || die "Another deploy is already running (lock: $STATE_DIR/deploy.lock)."
fi

current_branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
if [ "$current_branch" != "$BRANCH" ] && [ "$FORCE" -eq 0 ]; then
  die "This checkout is on '${current_branch:-unknown}', not '$BRANCH'. Run: git checkout $BRANCH  (or re-run with --force)."
fi

printf '%sGLOME deploy%s — %s\n' "$BOLD" "$OFF" "$(date '+%Y-%m-%d %H:%M:%S')"

# ------------------------------------------------------------------------------
# 1. What is new on origin/main?
# ------------------------------------------------------------------------------
say "Checking $REMOTE/$BRANCH for new commits"
git fetch --quiet --prune "$REMOTE" "$BRANCH" \
  || die "git fetch failed. Check the network connection and that this clone can reach the GitHub remote."

remote_sha="$(git rev-parse "$REMOTE/$BRANCH")"
head_sha="$(git rev-parse HEAD)"

deployed_sha=""
if [ -f "$DEPLOYED_FILE" ]; then
  deployed_sha="$(tr -d '[:space:]' < "$DEPLOYED_FILE")"
  if [ -n "$deployed_sha" ] && ! git cat-file -e "${deployed_sha}^{commit}" 2>/dev/null; then
    warn "The recorded deploy commit ${deployed_sha} is not in this clone (shallow clone or rewritten history). Falling back to HEAD."
    deployed_sha=""
  fi
fi

base_sha="${deployed_sha:-$head_sha}"

if [ "$FORCE" -eq 0 ] && [ "$base_sha" = "$remote_sha" ]; then
  printf '\n%sNothing to deploy.%s origin/%s is still at %s, the commit that is already deployed.\n' \
    "$GREEN" "$OFF" "$BRANCH" "${remote_sha:0:7}"
  if worktree_is_dirty; then
    warn "The working copy has local edits. They are NOT live; commit and push them, then run ./deploy.sh again."
  fi
  if [ "$head_sha" != "$remote_sha" ]; then
    warn "The checkout is not at origin/$BRANCH (local commits or a reset). They are NOT live until pushed."
  fi
  if [ -z "$deployed_sha" ] && [ "$DRY_RUN" -eq 0 ]; then
    # First run of this script on a server that already runs origin/main.
    record_deploy "$remote_sha" "already-current"
  fi
  printf 'To rebuild and redeploy anyway: ./deploy.sh --force\n'
  exit 0
fi

changed_files=""
if [ "$FORCE" -eq 0 ]; then
  changed_files="$(git diff --name-only "$base_sha" "$remote_sha" 2>/dev/null || true)"
fi

# ------------------------------------------------------------------------------
# 2. Split the changes into deployable stages
# ------------------------------------------------------------------------------
DETECT_BACKEND=0
DETECT_FRONTEND=0
NEED_DEPS=0
NEED_CONFIG=0
FULL=0

if [ "$FORCE" -eq 1 ]; then
  FULL=1
  info "--force: every stage will run."
else
  while IFS= read -r file; do
    [ -n "$file" ] || continue
    case "$file" in
      server/tests/*) ;; # tests are not shipped to the server
      package.json | package-lock.json | npm-shrinkwrap.json | server/package.json | server/package-lock.json | client/package.json | client/package-lock.json)
        NEED_DEPS=1
        ;;
      ecosystem.config.cjs | docker-compose.yml | docker-compose.db.yml | nginx.vps.conf.example)
        NEED_CONFIG=1
        ;;
      server/*) DETECT_BACKEND=1 ;;
      client/*) DETECT_FRONTEND=1 ;;
      deploy.sh | deploy-docker.sh | deploy/* | scripts/* | .github/* | docs/* | *.md | .gitignore | .gitattributes | .prettierrc) ;; # tooling/docs only
      *)
        FULL=1
        warn "Unrecognised path changed ($file) - falling back to a full deploy."
        ;;
    esac
  done <<< "$changed_files"

  # Dependency changes can affect both bundles.
  if [ "$NEED_DEPS" -eq 1 ]; then
    DETECT_BACKEND=1
    DETECT_FRONTEND=1
  fi
  # A new PM2 / compose config always needs the API restarted.
  if [ "$NEED_CONFIG" -eq 1 ]; then
    DETECT_BACKEND=1
  fi
fi

if [ "$FULL" -eq 1 ]; then
  DETECT_BACKEND=1
  DETECT_FRONTEND=1
  NEED_DEPS=1
  NEED_CONFIG=1
fi

# Stage filters only decide what to run now; the other stage still counts as pending.
RUN_BACKEND="$DETECT_BACKEND"
RUN_FRONTEND="$DETECT_FRONTEND"
if [ "$ONLY_BACKEND" -eq 1 ]; then
  RUN_FRONTEND=0
fi
if [ "$ONLY_FRONTEND" -eq 1 ]; then
  RUN_BACKEND=0
  NEED_CONFIG=0
fi

PENDING_OTHER=0
if [ "$ONLY_BACKEND" -eq 1 ] && [ "$DETECT_FRONTEND" -eq 1 ]; then
  PENDING_OTHER=1
fi
if [ "$ONLY_FRONTEND" -eq 1 ] && [ "$DETECT_BACKEND" -eq 1 ]; then
  PENDING_OTHER=1
fi

if [ "$FULL" -eq 0 ] && [ "$DETECT_BACKEND" -eq 0 ] && [ "$DETECT_FRONTEND" -eq 0 ]; then
  say "No backend or frontend changes on $BRANCH (${base_sha:0:7}..${remote_sha:0:7})"
  info "Only documentation/tooling files changed, so nothing needs to be redeployed."
  if [ "$DRY_RUN" -eq 0 ]; then
    sync_checkout
    record_deploy "$remote_sha" "no-runtime-change"
    info "Recorded ${remote_sha:0:7} as deployed; the running site was not touched."
  fi
  exit 0
fi

if [ "$RUN_BACKEND" -eq 0 ] && [ "$RUN_FRONTEND" -eq 0 ]; then
  say "Nothing to deploy for the selected stage"
  info "The changes on $BRANCH do not affect the stage selected by --backend-only/--frontend-only."
  if [ "$DRY_RUN" -eq 0 ] && [ "$PENDING_OTHER" -eq 0 ]; then
    sync_checkout
    record_deploy "$remote_sha" "stage-filtered"
  fi
  exit 0
fi

# ------------------------------------------------------------------------------
# 3. Show the plan
# ------------------------------------------------------------------------------
say "Deploy plan for ${remote_sha:0:7} (live: ${base_sha:0:7} on $BRANCH)"
if [ "$FULL" -eq 0 ] && [ -n "$changed_files" ]; then
  info "Changed files: $(printf '%s\n' "$changed_files" | grep -c . || true)"
  if git cat-file -e "${base_sha}^{commit}" 2>/dev/null; then
    git --no-pager log --oneline --no-decorate "$base_sha..$remote_sha" 2>/dev/null | sed 's/^/      /' || true
  fi
fi
info "backend:  $( [ "$RUN_BACKEND" -eq 1 ] && echo yes || echo 'no (unchanged)' )"
info "frontend: $( [ "$RUN_FRONTEND" -eq 1 ] && echo yes || echo 'no (unchanged)' )"
info "deps:     $( [ "$NEED_DEPS" -eq 1 ] && echo 'npm ci/install' || echo 'no (unchanged)' )"

if [ "$DRY_RUN" -eq 1 ]; then
  printf '\n%sDry run: the checkout was not updated and nothing was built or deployed.%s\n' "$DIM" "$OFF"
  exit 0
fi

# ------------------------------------------------------------------------------
# 4. Update the checkout
# ------------------------------------------------------------------------------
sync_checkout

# ------------------------------------------------------------------------------
# 5. Environment files
# ------------------------------------------------------------------------------
say "Checking production environment"
if [ ! -f "$APP_DIR/.env" ]; then
  warn "No .env found - generating first-run production secrets (mode 600)."
  (
    umask 077
    mongo_password="$(random_hex 24)"
    cat > .env <<EOF
NODE_ENV=production
PORT=5007
CLIENT_URL=https://glome.devsohail.tech
APP_URL=https://glome.devsohail.tech
MONGO_ROOT_USER=glome_admin
MONGO_ROOT_PASSWORD=${mongo_password}
MONGO_URI=mongodb://glome_admin:${mongo_password}@127.0.0.1:27019/glome?authSource=admin
JWT_ACCESS_SECRET=$(random_hex 32)
JWT_REFRESH_SECRET=$(random_hex 32)
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_EXPIRES=7d
CRON_ENABLED=true
ALLOW_SIMULATED_EMAIL=true
SMTP_HOST=
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
EMAIL_FROM="Glome <orders@glome.devsohail.tech>"
ADMIN_EMAIL=
ADMIN_PASSWORD=
ADMIN_NAME=
EOF
  )
  chmod 600 .env
  warn "Fill in SMTP_*, ADMIN_EMAIL and ADMIN_PASSWORD in $APP_DIR/.env, then run ./deploy.sh --force."
else
  chmod 600 .env 2>/dev/null || warn "Could not chmod 600 .env (check ownership with: ls -l .env)."
fi

if [ ! -r "$APP_DIR/.env" ]; then
  die "$APP_DIR/.env is not readable by $(id -un). Fix it with: sudo chown $(id -un) .env && chmod 600 .env"
fi

CLIENT_URL="$(env_get CLIENT_URL)"
CLIENT_URL="${CLIENT_URL%%,*}"
[ -n "$CLIENT_URL" ] || CLIENT_URL="https://glome.devsohail.tech"

APP_URL="$(env_get APP_URL)"
APP_URL="${APP_URL%%,*}"
[ -n "$APP_URL" ] || APP_URL="$CLIENT_URL"
if [ "$(env_get APP_URL)" != "$APP_URL" ]; then
  env_set APP_URL "$APP_URL"
  info "APP_URL normalised to $APP_URL"
fi

if [ -z "$(env_get JWT_ACCESS_SECRET)" ]; then
  env_set JWT_ACCESS_SECRET "$(random_hex 32)"
  warn "JWT_ACCESS_SECRET was missing - generated a new one (existing sessions become invalid)."
fi
if [ -z "$(env_get JWT_REFRESH_SECRET)" ]; then
  env_set JWT_REFRESH_SECRET "$(random_hex 32)"
  warn "JWT_REFRESH_SECRET was missing - generated a new one (existing sessions become invalid)."
fi

if [ -z "$(env_get MONGO_URI)" ]; then
  mongo_app_password="$(env_get MONGO_APP_PASSWORD)"
  mongo_root_password="$(env_get MONGO_ROOT_PASSWORD)"
  if [ -n "$mongo_app_password" ]; then
    mongo_app_user="$(env_get MONGO_APP_USER)"
    mongo_app_user="${mongo_app_user:-glome_app}"
    env_set MONGO_URI "mongodb://${mongo_app_user}:${mongo_app_password}@127.0.0.1:27019/glome?authSource=glome"
    info "Derived MONGO_URI from MONGO_APP_USER/MONGO_APP_PASSWORD."
  elif [ -n "$mongo_root_password" ]; then
    mongo_root_user="$(env_get MONGO_ROOT_USER)"
    mongo_root_user="${mongo_root_user:-glome_admin}"
    env_set MONGO_URI "mongodb://${mongo_root_user}:${mongo_root_password}@127.0.0.1:27019/glome?authSource=admin"
    info "Derived MONGO_URI from the root MongoDB credentials."
  else
    warn "MONGO_URI is missing and .env has no MongoDB password - the API cannot reach the database."
  fi
fi

if [ -z "$(env_get SMTP_HOST)" ] || [ -z "$(env_get SMTP_USER)" ] || [ -z "$(env_get SMTP_PASS)" ]; then
  if [ -z "$(env_get ALLOW_SIMULATED_EMAIL)" ]; then
    env_set ALLOW_SIMULATED_EMAIL true
  fi
  warn "SMTP is not configured: running with ALLOW_SIMULATED_EMAIL=true (emails logged only until SMTP_* is set)."
fi

if [ -d "$APP_DIR/server" ]; then
  cp "$APP_DIR/.env" "$APP_DIR/server/.env" 2>/dev/null \
    || warn "Could not refresh server/.env (owned by another user?)."
  chmod 600 "$APP_DIR/server/.env" 2>/dev/null || true
fi

if [ ! -f "$APP_DIR/client/.env" ]; then
  printf 'VITE_API_URL=/api/v1\n' > "$APP_DIR/client/.env"
fi

API_PORT="$(env_get PORT)"
API_PORT="${API_PORT:-5007}"
PM2_NAME="${PM2_NAME:-glome-server}"

# ------------------------------------------------------------------------------
# 6. MongoDB container (started only when it is not already running)
# ------------------------------------------------------------------------------
if command -v docker > /dev/null 2>&1; then
  if [ "$RUN_BACKEND" -eq 1 ] && [ -z "$(docker ps --filter "name=glome-mongo" --filter "status=running" --format '{{.Names}}' 2>/dev/null || true)" ]; then
    say "Starting MongoDB container"
    MONGO_ROOT_USER="$(env_get MONGO_ROOT_USER)"
    MONGO_ROOT_PASSWORD="$(env_get MONGO_ROOT_PASSWORD)"
    MONGO_ROOT_USER="${MONGO_ROOT_USER:-glome_admin}"
    MONGO_ROOT_USER="$MONGO_ROOT_USER" MONGO_ROOT_PASSWORD="$MONGO_ROOT_PASSWORD" \
      docker compose -f docker-compose.db.yml up -d mongo \
      || die "Could not start the MongoDB container (docker compose -f docker-compose.db.yml up -d mongo)."
    for _ in $(seq 1 60); do
      if docker exec glome-mongo mongosh --quiet --eval "db.adminCommand('ping')" > /dev/null 2>&1; then break; fi
      sleep 1
    done
  fi

  # Provision the least-privilege application user (idempotent).
  if [ "$RUN_BACKEND" -eq 1 ] && docker ps --filter "name=glome-mongo" --filter "status=running" -q | grep -q .; then
    MONGO_ROOT_USER="$(env_get MONGO_ROOT_USER)"
    MONGO_ROOT_PASSWORD="$(env_get MONGO_ROOT_PASSWORD)"
    MONGO_APP_USER="$(env_get MONGO_APP_USER)"
    MONGO_APP_PASSWORD="$(env_get MONGO_APP_PASSWORD)"
    MONGO_ROOT_USER="${MONGO_ROOT_USER:-glome_admin}"
    MONGO_APP_USER="${MONGO_APP_USER:-glome_app}"
    MONGO_APP_PASSWORD="${MONGO_APP_PASSWORD:-$MONGO_ROOT_PASSWORD}"
    docker exec glome-mongo mongosh admin -u "${MONGO_ROOT_USER}" -p "${MONGO_ROOT_PASSWORD}" --authenticationDatabase admin --quiet --eval "
      try {
        db.createUser({ user: '${MONGO_ROOT_USER}', pwd: '${MONGO_ROOT_PASSWORD}', roles: [{ role: 'root', db: 'admin' }] });
      } catch(e) {
        try { db.changeUserPassword('${MONGO_ROOT_USER}', '${MONGO_ROOT_PASSWORD}'); } catch(err) {}
      }
      const glomeDb = db.getSiblingDB('glome');
      try {
        glomeDb.createUser({ user: '${MONGO_APP_USER}', pwd: '${MONGO_APP_PASSWORD}', roles: [{ role: 'readWrite', db: 'glome' }, { role: 'dbAdmin', db: 'glome' }] });
      } catch(e) {
        try { glomeDb.changeUserPassword('${MONGO_APP_USER}', '${MONGO_APP_PASSWORD}'); } catch(err) {}
      }
    " > /dev/null 2>&1 || warn "MongoDB user provisioning returned an error (continuing)."
  fi
else
  warn "docker is not installed - skipping the MongoDB container check."
fi

# ------------------------------------------------------------------------------
# 7. Dependencies (only when package files changed or node_modules is missing)
# ------------------------------------------------------------------------------
if [ "$NEED_DEPS" -eq 1 ] || [ ! -d "$APP_DIR/node_modules" ]; then
  say "Installing npm dependencies"
  if [ -f "$APP_DIR/package-lock.json" ]; then
    npm ci --no-audit --no-fund --loglevel=error \
      || { warn "npm ci failed - falling back to npm install."; npm install --no-audit --no-fund --loglevel=error; } \
      || die "Dependency installation failed."
  else
    npm install --no-audit --no-fund --loglevel=error || die "Dependency installation failed."
  fi
  ok "Dependencies installed."
fi

# ------------------------------------------------------------------------------
# 8. Backend (PM2 + health probe, automatic rollback if the probe fails)
# ------------------------------------------------------------------------------
mkdir -p "$APP_DIR/logs" "$APP_DIR/server/uploads"

if [ "$RUN_BACKEND" -eq 1 ]; then
  say "Deploying backend (pm2: $PM2_NAME, port $API_PORT)"
  command -v pm2 > /dev/null 2>&1 || die "pm2 is not installed. Run: npm install -g pm2"
  command -v curl > /dev/null 2>&1 || die "curl is not installed (needed for the health probe)."

  if pm2 describe "$PM2_NAME" > /dev/null 2>&1; then
    pm2 reload ecosystem.config.cjs --update-env
  else
    pm2 start ecosystem.config.cjs
  fi
  pm2 save > /dev/null 2>&1 || true

  # Log rotation, so the VPS disk does not fill up with pm2 logs.
  if ! pm2 describe pm2-logrotate > /dev/null 2>&1; then
    pm2 install pm2-logrotate > /dev/null 2>&1 || true
    pm2 set pm2-logrotate:max_size 20M > /dev/null 2>&1 || true
    pm2 set pm2-logrotate:retain 14 > /dev/null 2>&1 || true
    pm2 set pm2-logrotate:compress true > /dev/null 2>&1 || true
  fi

  healthy=0
  for _ in $(seq 1 30); do
    if curl -fs -m 3 -o /dev/null "http://127.0.0.1:${API_PORT}/health"; then
      healthy=1
      break
    fi
    sleep 1
  done

  if [ "$healthy" -ne 1 ]; then
    pm2 logs "$PM2_NAME" --lines 30 --nostream || true
    if [ -n "$deployed_sha" ] && [ "$deployed_sha" != "$remote_sha" ]; then
      warn "The API did not become healthy - rolling back to the last deployed commit (${deployed_sha:0:7})."
      git reset --hard --quiet "$deployed_sha" || true
      if [ "$NEED_DEPS" -eq 1 ]; then
        npm ci --no-audit --no-fund --loglevel=error > /dev/null 2>&1 \
          || npm install --no-audit --no-fund --loglevel=error > /dev/null 2>&1 \
          || true
      fi
      pm2 reload ecosystem.config.cjs --update-env > /dev/null 2>&1 || true
      for _ in $(seq 1 20); do
        if curl -fs -m 3 -o /dev/null "http://127.0.0.1:${API_PORT}/health"; then
          warn "Rollback complete: the previous API version answers again."
          break
        fi
        sleep 1
      done
    fi
    die "The API did not answer on http://127.0.0.1:${API_PORT}/health after the reload (logs above). This deploy was not recorded; fix the error and run ./deploy.sh again."
  fi
  ok "API healthy on port $API_PORT."

  node "$APP_DIR/server/src/seed/seed-catalogue.js" || warn "Catalogue verification failed (non-fatal)."
fi

# ------------------------------------------------------------------------------
# 9. Frontend (production build + atomic publish)
# ------------------------------------------------------------------------------
if [ "$RUN_FRONTEND" -eq 1 ]; then
  say "Building frontend"
  npm run build -w client || die "The client production build failed."
  publish_frontend
fi

# ------------------------------------------------------------------------------
# 10. nginx reverse proxy (only injected when a route is missing)
# ------------------------------------------------------------------------------
if command -v nginx > /dev/null 2>&1 && [ "$RUN_BACKEND" -eq 1 ]; then
  if ! grep -rq "proxy_pass.*5007/api" /etc/nginx/ 2>/dev/null; then
    say "Checking nginx reverse proxy for /api/ on port 5007"
    CONF_FILE=""
    for candidate in /etc/nginx/sites-available/glome.conf /etc/nginx/sites-available/default /etc/nginx/conf.d/glome.conf; do
      if [ -f "$candidate" ]; then
        CONF_FILE="$candidate"
        break
      fi
    done
    if [ -z "$CONF_FILE" ]; then
      CONF_FILE="$(grep -l "glome.devsohail.tech" /etc/nginx/sites-enabled/* 2>/dev/null | head -n 1 || true)"
    fi

    if [ -n "$CONF_FILE" ] && [ -f "$CONF_FILE" ]; then
      sudo cp "$CONF_FILE" "${CONF_FILE}.bak" 2>/dev/null || true
      sudo node -e '
const fs = require("fs");
const file = process.argv[1];
let content = fs.readFileSync(file, "utf8");
if (content.includes("location ^~ /api/") || content.includes("location /api/")) process.exit(0);
const snippet = `
    # API reverse proxy -> PM2 Node.js backend on port 5007
    location ^~ /api/ {
        proxy_pass http://127.0.0.1:5007/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 60s;
        proxy_read_timeout 60s;
    }
    location ^~ /uploads/ {
        proxy_pass http://127.0.0.1:5007/uploads/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    location ^~ /socket.io/ {
        proxy_pass http://127.0.0.1:5007/socket.io/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
    }
`;
const lastBrace = content.lastIndexOf("}");
if (lastBrace === -1) process.exit(1);
content = content.slice(0, lastBrace) + snippet + "\n" + content.slice(lastBrace);
fs.writeFileSync(file, content);
console.log("Injected the API/uploads/socket.io reverse proxy into " + file);
' "$CONF_FILE" 2>/dev/null || true

      if ! sudo nginx -t > /dev/null 2>&1; then
        warn "nginx config test failed after the injection - restoring the backup."
        sudo cp "${CONF_FILE}.bak" "$CONF_FILE" 2>/dev/null || true
        sudo nginx -t > /dev/null 2>&1 || warn "nginx is still failing its config test; fix /etc/nginx by hand."
      fi
      sudo nginx -t > /dev/null 2>&1 && (sudo systemctl reload nginx 2>/dev/null || systemctl reload nginx 2>/dev/null || true)
    else
      warn "No nginx site config found for the domain; the API proxy may be missing."
    fi
  fi
fi

# ------------------------------------------------------------------------------
# 11. Record and summarise
# ------------------------------------------------------------------------------
if [ "$PENDING_OTHER" -eq 1 ]; then
  warn "The other stage still has pending changes, so ${remote_sha:0:7} was NOT recorded as deployed."
  warn "Run ./deploy.sh (without --backend-only/--frontend-only) to finish the deployment."
else
  record_deploy "$remote_sha" "backend=${RUN_BACKEND} frontend=${RUN_FRONTEND} deps=${NEED_DEPS}"
fi

printf '\n%s==============================================================================%s\n' "$GREEN" "$OFF"
printf '%s Deployment complete: %s%s\n' "$GREEN" "${remote_sha:0:7}" "$OFF"
printf '%s==============================================================================%s\n' "$GREEN" "$OFF"
info "Commit:   $(git log -1 --format='%s' "$remote_sha")"
info "Backend:  $( [ "$RUN_BACKEND" -eq 1 ] && echo "reloaded (pm2: $PM2_NAME, port $API_PORT)" || echo 'unchanged' )"
info "Frontend: $( [ "$RUN_FRONTEND" -eq 1 ] && echo "rebuilt and published to ${WEB_ROOT:-/var/www/glome/html}" || echo 'unchanged' )"
info "Site:     ${CLIENT_URL}"
if [ -n "$deployed_sha" ]; then
  info "Rollback: git reset --hard ${deployed_sha}; npm ci; pm2 reload ecosystem.config.cjs --update-env; npm run build -w client"
fi
printf '\n'
