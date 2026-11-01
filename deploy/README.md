# GLOME Production Deployment System

This folder provides a zero-downtime atomic release pipeline and server provisioning system modeled directly for high-reliability production servers.

---

## Directory Structure

```
deploy/
├── deploy.conf                              # Configuration variables (Domain, Branch, Ports, Web Root)
├── deploy.sh                                # Automated release script with atomic symlink switching
├── setup-server.sh                          # Idempotent server provisioning script (Nginx, Node 20, PM2, Certbot, Docker)
├── ecosystem.config.cjs                     # Production PM2 process configuration
├── docker-compose.yml                       # Production MongoDB database container
├── nginx/
│   └── glome.deveolpersohail.online.conf   # Production Nginx reverse proxy & HTTPS configuration
├── env/
│   ├── root.env.example                     # Environment template for repository root .env
│   └── server.env.production.example        # Environment template for server/.env
└── README.md                                # Deployment documentation (this file)
```

---

## Initial Server Setup (One-Time)

On a fresh Ubuntu 22.04 or 24.04 LTS server:

1. **Clone the repository**:
   ```bash
   git clone https://github.com/SohailShabbir867/Glome.git /var/www/glome-repo
   cd /var/www/glome-repo
   ```

2. **Run Server Provisioning** (as a sudoer user):
   ```bash
   sudo CERTBOT_EMAIL=your-email@example.com bash deploy/setup-server.sh
   ```
   *(Or pass `CERTBOT_EMAIL=none` if you prefer not to register an email with Let's Encrypt).*

3. **Configure Secrets**:
   ```bash
   cp deploy/env/root.env.example .env
   cp deploy/env/server.env.production.example server/.env
   nano .env
   nano server/.env
   ```

4. **Perform First Release**:
   ```bash
   bash deploy/deploy.sh
   ```

---

## Daily Deployments

Whenever new commits are pushed to `origin/main`, SSH into your server and run:

```bash
cd /var/www/glome-repo
bash deploy/deploy.sh
```

- **Smart No-Op**: If nothing changed on `main`, the script exits immediately without downtime.
- **Force Rebuild**: To re-run the build and release pipeline even without new commits:
  ```bash
  bash deploy/deploy.sh --force
  ```

---

## Nginx Updates

If you modify `deploy/nginx/glome.deveolpersohail.online.conf`, apply changes instantly:

```bash
sudo bash deploy/setup-server.sh --nginx
```

---

## Process & Database Management

- **PM2 Status**: `pm2 status`
- **API Logs**: `pm2 logs glome-server`
- **Database Logs**: `docker logs glome-mongo`
- **Nginx Error Logs**: `sudo tail -f /var/log/nginx/error.log`

