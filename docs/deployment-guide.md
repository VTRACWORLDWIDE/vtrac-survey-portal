# VTRAC Survey Portal Google Cloud VM Deployment Guide

## 1. Install Server Dependencies

Use an Ubuntu VM and allow HTTP/HTTPS traffic.

```bash
sudo apt update
sudo apt install -y nodejs npm postgresql postgresql-contrib nginx git
```

For production, Node.js 20 is recommended.

## 2. Configure PostgreSQL

```bash
sudo -u postgres createdb vtrac_survey
sudo -u postgres psql -c "CREATE USER vtrac_user WITH PASSWORD 'change-this-password';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE vtrac_survey TO vtrac_user;"
psql postgresql://vtrac_user:change-this-password@localhost:5432/vtrac_survey < vtrac-survey-portal/db/schema.sql
```

## 3. Backend

```bash
cd vtrac-survey-portal/backend
npm install --omit=dev
cp .env.example .env
```

Set `.env`:

```text
PORT=8081
DATABASE_URL=postgres://vtrac_user:change-this-password@localhost:5432/vtrac_survey
CORS_ORIGIN=https://your-domain.example
ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace-with-a-strong-password
CLIENT_USERNAME=client
CLIENT_PASSWORD=replace-with-a-strong-client-password
ADMIN_TOKEN_SECRET=replace-with-a-long-random-secret
```

Create a service:

```bash
sudo tee /etc/systemd/system/vtrac-survey-api.service >/dev/null <<'EOF'
[Unit]
Description=VTRAC Survey API
After=network.target

[Service]
Type=simple
WorkingDirectory=/home/ubuntu/vtrac-survey-portal/backend
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=5
User=ubuntu

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now vtrac-survey-api
```

## 4. Frontend and Nginx

```bash
cd vtrac-survey-portal/frontend
npm install
npm run build
```

```bash
sudo tee /etc/nginx/sites-available/vtrac-survey >/dev/null <<'EOF'
server {
  listen 80;
  server_name _;

  root /home/ubuntu/vtrac-survey-portal/frontend/dist;
  index index.html;

  location /api/ {
    proxy_pass http://127.0.0.1:8081/api/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location / {
    try_files $uri /index.html;
  }
}
EOF

sudo ln -s /etc/nginx/sites-available/vtrac-survey /etc/nginx/sites-enabled/vtrac-survey
sudo nginx -t
sudo systemctl reload nginx
```

## 5. Pilot Checks

- Open `/` on mobile and submit one response.
- Open `/admin`, login as admin, and create or edit a project form.
- Open `/client`, login as client, and confirm only collection metrics are visible.
- Open `/p/{project-slug}` on mobile and submit one response.
- Capture GPS once from a mobile browser.
- Open `/admin` and confirm totals update.
- Download CSV and Excel.
- Restart the VM and confirm the API restarts with `systemctl status vtrac-survey-api`.

## 6. Subdomain and HTTPS

Create an `A` record in your domain DNS:

```text
survey.your-domain.example  A  <vm-public-ip>
```

Update Nginx `server_name`:

```nginx
server_name survey.your-domain.example;
```

Install Certbot and issue an HTTPS certificate:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d survey.your-domain.example
```

After HTTPS is live, update `CORS_ORIGIN` in `backend/.env`:

```text
CORS_ORIGIN=https://survey.your-domain.example
```

Then restart the API:

```bash
sudo systemctl restart vtrac-survey-api
```

## 7. Production frontend publication

The VM builds the frontend from the repository, but Nginx serves the separate `/var/www/vtrac-survey` directory. Publish the compiled assets there only after the build succeeds. Back up the current frontend first, copy assets before activating the new HTML, then validate and reload Nginx.

```bash
cd /home/nagendrareddy/vtrac-survey-portal
git checkout feature/surveyos-p3b-data-quality
git pull --ff-only origin feature/surveyos-p3b-data-quality
sudo cp -a /var/www/vtrac-survey "/var/www/vtrac-survey.backup.$(date +%Y%m%d%H%M%S)"
cd frontend
npm run build
sudo rsync -a --delete dist/assets/ /var/www/vtrac-survey/assets/
sudo install -m 0644 dist/index.html /var/www/vtrac-survey/index.html
sudo nginx -t
sudo systemctl reload nginx
curl -fsS http://127.0.0.1:8081/api/health
```

Verify the public HTML references the newly built JavaScript bundle before declaring deployment complete. Do not restart the API for frontend-only changes.
