#!/usr/bin/env bash
# Deploys GLOME from the main branch. Run it on the server whenever you want a release:
#
#   bash deploy/deploy.sh            fetch main; deploy only if something new was pushed since the last deploy
#   bash deploy/deploy.sh --force    rebuild and deploy again even when nothing is new
#
# Frontend: built, copied to a new folder under $WEB_ROOT/releases and served atomically by nginx.
# Backend:  dependencies verified, database backed up, then reloaded under pm2.
# If anything fails the website symlink is not switched and the deploy is not recorded.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
# shellcheck source=deploy/deploy.conf
source "$ROOT/deploy/deploy.conf"

STATE_DIR="$ROOT/.deploy"
DEPLOYED_FILE="$STATE_DIR/deployed-sha"
PUBLIC_URL="https://$DOMAIN"

if [ -t 1 ]; then BOLD=$'\033[1;36m'; RED=$'\033[1;31m'; OFF=$'\033[0m'; else BOLD=''; RED=''; OFF=''; fi
say() { printf '\n%s==> %s%s\n' "$BOLD" "$*" "$OFF"; }
die() { printf '\n%sERROR: %s%s\n' "$RED" "$*" "$OFF" >&2; exit 1; }

FORCE=0
for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    -h | --help) sed -n '2,9p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "Unknown option: $arg (use --force, or --help)" ;;
  esac
done

# ---------------------------------------------------------------------------------------------
# Step 1: Check for updates on git remote
# ---------------------------------------------------------------------------------------------
if [ "${DEPLOY_STAGE:-}" != "build" ]; then
  command -v git > /dev/null || die "git is not installed."

  mkdir -p "$STATE_DIR"
  if command -v flock > /dev/null; then
    exec 9> "$ROOT/.deploy.lock"
    flock -n 9 || die "Another deploy is already running."
  fi

  current_branch="$(git rev-parse --abbrev-ref HEAD)"
  [ "$current_branch" = "$BRANCH" ] || die "This copy of the code is on '$current_branch'. Run: git checkout $BRANCH"
  if ! git diff --quiet || ! git diff --cached --quiet; then
    git status --short
    die "Files on this server were edited directly (listed above). Undo or commit them first to prevent pull collisions."
  fi

  say "Checking $REMOTE/$BRANCH for new changes"
  git fetch --quiet "$REMOTE" "$BRANCH"
  remote_sha="$(git rev-parse "$REMOTE/$BRANCH")"
  deployed_sha="$(cat "$DEPLOYED_FILE" 2> /dev/null || true)"

  if [ "$remote_sha" = "$deployed_sha" ] && [ "$FORCE" -eq 0 ]; then
    echo "No changes on $BRANCH since the last deploy (${remote_sha:0:7}). Nothing was deployed."
    echo "To rebuild and deploy anyway: bash deploy/deploy.sh --force"
    exit 0
  fi

  if [ -n "$deployed_sha" ] && git cat-file -e "$deployed_sha^{commit}" 2> /dev/null; then
    echo "New since the last deploy (${deployed_sha:0:7}):"
    git --no-pager log --oneline --no-decorate "$deployed_sha..$remote_sha" | sed 's/^/  /'
  else
    echo "First deploy of ${remote_sha:0:7}."
  fi

  git merge --ff-only --quiet "$REMOTE/$BRANCH" \
    || die "$BRANCH on this server has commits that are not on $REMOTE/$BRANCH, so it cannot be fast-forwarded."
  DEPLOY_STAGE=build exec bash "$ROOT/deploy/deploy.sh" "$@"
fi

# ---------------------------------------------------------------------------------------------
# Step 2: Build and release
# ---------------------------------------------------------------------------------------------
SHA="$(git rev-parse HEAD)"
trap 'printf "\n%sThe deploy stopped at line %s. The website files were not switched and this release was not recorded; fix the problem above and run the script again.%s\n" "$RED" "$LINENO" "$OFF" >&2' ERR

say "Deploying ${SHA:0:7} to $PUBLIC_URL"

for tool in node npm pm2 docker curl; do
  command -v "$tool" > /dev/null || die "'$tool' is not installed. Run: sudo bash deploy/setup-server.sh"
done
node_major="$(node -p 'process.versions.node.split(".")[0]')"
[ "$node_major" -ge 20 ] || die "Node 20 or newer is needed (detected $(node -v))."
docker compose version > /dev/null 2>&1 || die "'docker compose' is not available."

[ -f "$ROOT/.env" ] || die "Missing $ROOT/.env. Copy deploy/env/root.env.example to .env and fill it in."
if [ ! -f "$ROOT/server/.env" ]; then
  say "Generating server/.env from root .env"
  cp "$ROOT/.env" "$ROOT/server/.env"
fi

say "Starting and verifying database container"
compose=(docker compose --env-file "$ROOT/.env" -f "$ROOT/deploy/docker-compose.yml")
"${compose[@]}" up -d
for _ in $(seq 1 60); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' "$DB_CONTAINER" 2> /dev/null)" = "healthy" ] && break
  sleep 1
done
[ "$(docker inspect -f '{{.State.Health.Status}}' "$DB_CONTAINER" 2> /dev/null)" = "healthy" ] \
  || die "The database container '$DB_CONTAINER' is not healthy. Check: docker logs $DB_CONTAINER"

say "Installing npm packages"
if [ -f "$ROOT/package-lock.json" ]; then
  npm ci --no-audit --no-fund --loglevel=error || npm install --no-audit --no-fund --loglevel=error
else
  npm install --no-audit --no-fund --loglevel=error
fi

# Allow a prebuilt public client to keep Vite off low-memory servers.
# The commit identifies the archive. The caller supplies its checksum independently.
release="$WEB_ROOT/releases/$(date +%Y%m%d-%H%M%S)-${SHA:0:7}"
if [ -n "${GLOME_CLIENT_SHA256:-}" ]; then
  archive="$STATE_DIR/client-$SHA.tgz"
  [[ "$GLOME_CLIENT_SHA256" =~ ^[0-9a-f]{64}$ ]] || die "Invalid client digest."
  [ -f "$archive" ] || die "Missing client archive for $SHA."
  say "Verifying prebuilt frontend client"
  printf '%s  %s\n' "$GLOME_CLIENT_SHA256" "$archive" | sha256sum --check --status || die "Client checksum mismatch."
  # Only regular public files and directories belong in a static frontend release.
  tar -tzf "$archive" | awk '/^\// || /(^|\/)\.\.(\/|$)/ {exit 1}' || die "Unsafe client path."
  tar -tvzf "$archive" | awk '!/^[-d]/ {exit 1}' || die "Unsupported client archive entry."
  mkdir "$release"
  tar --no-same-owner --no-same-permissions -xzf "$archive" -C "$release"
  [ -s "$release/index.html" ] && [ -d "$release/assets" ] || die "Client output is incomplete."
else
  say "Building frontend client"
  npm run build -w client
  mkdir -p "$release" || die "Cannot write to $WEB_ROOT. Run: sudo bash deploy/setup-server.sh"
  cp -a "$ROOT/client/dist/." "$release/"
fi

# Keep fingerprinted static assets from previous release so open client tabs don't fail
if [ -d "$WEB_ROOT/current/assets" ]; then
  cp -an "$WEB_ROOT/current/assets/." "$release/assets/" 2>/dev/null || true
  find "$release/assets" -type f -mtime +30 -delete 2>/dev/null || true
fi

say "Backing up MongoDB database before switching release"
mkdir -p "$BACKUP_DIR"
backup="$BACKUP_DIR/glome-$(date +%Y%m%d-%H%M%S)-before-${SHA:0:7}.archive"
# Use credentials already mounted in the DB container. Keep the archive private.
if (umask 077; docker exec "$DB_CONTAINER" sh -c 'mongodump --db "$1" --authenticationDatabase admin --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --archive' sh "$DB_NAME" > "$backup.part" 2>/dev/null) && [ -s "$backup.part" ]; then
  mv "$backup.part" "$backup"
  echo "Saved database backup to $backup"
else
  rm -f "$backup.part"
  die "Could not back up the GLOME database. The live release has not been switched."
fi
ls -1t "$BACKUP_DIR"/glome-*.archive 2> /dev/null | tail -n +"$((KEEP_BACKUPS + 1))" | xargs -r rm -f 2>/dev/null || true

# Only explicit imports or admin edits can modify merchandise during a release.

say "Restarting API backend via PM2"
PM2_NAME="$PM2_NAME" pm2 startOrReload "$ROOT/deploy/ecosystem.config.cjs" --update-env
pm2 save > /dev/null

healthy=0
for _ in $(seq 1 40); do
  if curl -fs -m 3 -o /dev/null "http://127.0.0.1:$API_PORT/health"; then healthy=1; break; fi
  sleep 1
done
if [ "$healthy" -ne 1 ]; then
  pm2 logs "$PM2_NAME" --lines 40 --nostream || true
  die "The API did not answer on port $API_PORT after the restart (logs above)."
fi

say "Atomically switching website release symlink"
ln -sfn "$release" "$WEB_ROOT/current.new"
mv -T "$WEB_ROOT/current.new" "$WEB_ROOT/current"
ls -1dt "$WEB_ROOT"/releases/* | tail -n +"$((KEEP_RELEASES + 1))" | xargs -r rm -rf 2>/dev/null || true

installed_nginx="/etc/nginx/sites-available/$DOMAIN.conf"
if [ -f "$installed_nginx" ] && ! diff -q "$ROOT/deploy/nginx/$DOMAIN.conf" "$installed_nginx" > /dev/null 2>&1; then
  echo "Note: deploy/nginx/$DOMAIN.conf has updates. To apply: sudo bash deploy/setup-server.sh --nginx"
fi

echo "${SHA}" > "$DEPLOYED_FILE"
printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$SHA" >> "$STATE_DIR/history.log"

trap - ERR
say "Done. ${SHA:0:7} is live at $PUBLIC_URL"

