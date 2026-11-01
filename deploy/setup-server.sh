#!/usr/bin/env bash
# One-time preparation of a fresh Ubuntu 22.04 / 24.04 server for GLOME. Run it once, as root, from the cloned repository:
#
#   sudo CERTBOT_EMAIL=you@example.com bash deploy/setup-server.sh
#   sudo CERTBOT_EMAIL=none bash deploy/setup-server.sh     no email: certificates still renew, but no expiry warnings are sent
#   sudo bash deploy/setup-server.sh --nginx        later: only install the nginx file from this repository again
#
# It installs nginx, Node 20, pm2, Docker and Certbot, gets the HTTPS certificate for the domain,
# opens the firewall (22, 80, 443) and makes pm2 start on boot.
# The domain's DNS (an A record pointing to this server) must already be in place, or the certificate step fails.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=deploy/deploy.conf
source "$ROOT/deploy/deploy.conf"

say() { printf '\n==> %s\n' "$*"; }
die() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Run this with sudo."
# The person who will run deploy.sh (it must not run as root). Usually the one who typed sudo.
DEPLOY_USER="${DEPLOY_USER:-${SUDO_USER:-}}"
[ -n "$DEPLOY_USER" ] && [ "$DEPLOY_USER" != "root" ] || die "Run it with sudo from a normal user account (or set DEPLOY_USER=thatuser)."
DEPLOY_HOME="$(getent passwd "$DEPLOY_USER" | cut -d: -f6)"
SITE="/etc/nginx/sites-available/$DOMAIN.conf"

install_nginx_site() {
  say "Installing the nginx file for $DOMAIN"
  [ -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ] || die "No certificate for $DOMAIN yet. Run this script without --nginx first."
  cp "$ROOT/deploy/nginx/$DOMAIN.conf" "$SITE"
  ln -sfn "$SITE" "/etc/nginx/sites-enabled/$DOMAIN.conf"
  nginx -t
  systemctl reload nginx
}

if [ "${1:-}" = "--nginx" ]; then
  install_nginx_site
  exit 0
fi
[ -n "${CERTBOT_EMAIL:-}" ] || die "Give an email address for certificate notices:  sudo CERTBOT_EMAIL=you@example.com bash deploy/setup-server.sh  (or CERTBOT_EMAIL=none for no email)"
if [ "$CERTBOT_EMAIL" = "none" ]; then CERTBOT_CONTACT=(--register-unsafely-without-email); else CERTBOT_CONTACT=(--email "$CERTBOT_EMAIL"); fi

export DEBIAN_FRONTEND=noninteractive
say "Installing nginx, git, certbot, and curl"
apt-get update -qq
apt-get install -y -qq nginx git curl ca-certificates gnupg certbot > /dev/null

# Docker is only installed when the server has none (an existing Docker is left alone).
if ! docker compose version > /dev/null 2>&1; then
  say "Installing Docker"
  apt-get install -y -qq docker.io docker-compose-v2 > /dev/null
fi
systemctl enable --now docker nginx > /dev/null
usermod -aG docker "$DEPLOY_USER"

if ! command -v node > /dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  say "Installing Node.js 20"
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_20.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
  apt-get update -qq
  apt-get install -y -qq nodejs > /dev/null
fi
command -v pm2 > /dev/null || { say "Installing pm2"; npm install -g pm2 --silent; }

say "Creating folders with ownership for $DEPLOY_USER"
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$WEB_ROOT" "$WEB_ROOT/releases" "$BACKUP_DIR" "$ROOT/server/uploads" "$ROOT/logs"
install -d -m 0755 /var/www/certbot

say "Configuring firewall for web traffic (ports 80 & 443)"
if iptables -S INPUT 2> /dev/null | grep -q -- '-j REJECT' && dpkg -s netfilter-persistent > /dev/null 2>&1; then
  open_port() {
    iptables -C INPUT -p "$2" -m state --state NEW --dport "$1" -j ACCEPT 2> /dev/null && return 0
    reject_line="$(iptables -S INPUT | grep -n -- '-j REJECT' | head -1 | cut -d: -f1)"
    iptables -I INPUT "$((reject_line - 1))" -p "$2" -m state --state NEW --dport "$1" -j ACCEPT
  }
  open_port 80 tcp; open_port 443 tcp
  netfilter-persistent save > /dev/null
  iptables -S INPUT | sed 's/^/  /'
else
  apt-get install -y -qq ufw > /dev/null
  ufw allow OpenSSH > /dev/null
  ufw allow 80/tcp > /dev/null
  ufw allow 443/tcp > /dev/null
  ufw --force enable > /dev/null
  ufw status | sed 's/^/  /'
fi

if [ ! -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
  say "Getting the HTTPS certificate for $DOMAIN"
  rm -f /etc/nginx/sites-enabled/default
  cat > "/etc/nginx/sites-available/$DOMAIN.conf" << EOF
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 404; }
}
EOF
  ln -sfn "/etc/nginx/sites-available/$DOMAIN.conf" "/etc/nginx/sites-enabled/$DOMAIN.conf"
  nginx -t && systemctl reload nginx
  certbot certonly --webroot -w /var/www/certbot -d "$DOMAIN" "${CERTBOT_CONTACT[@]}" --agree-tos --no-eff-email --non-interactive
fi

# Certificates renew automatically via certbot timer; reload nginx when updated
install -d /etc/letsencrypt/renewal-hooks/deploy
printf '#!/bin/sh\nsystemctl reload nginx\n' > /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
install_nginx_site

say "Configuring pm2 to restart on boot"
env PATH="$PATH" pm2 startup systemd -u "$DEPLOY_USER" --hp "$DEPLOY_HOME" > /dev/null || true

cat << EOF

The server is ready for $DOMAIN. Next, as $DEPLOY_USER (sign out and in once, so the docker group applies):

  1. cp deploy/env/root.env.example .env                     and fill in secrets
  2. cp deploy/env/server.env.production.example server/.env and verify connection
  3. bash deploy/deploy.sh                                   builds and launches everything
  4. First time only, to seed initial store catalogue:
       node server/src/seed/seed-catalogue.js

Whenever updates are pushed to $BRANCH, simply run:  bash deploy/deploy.sh
EOF

