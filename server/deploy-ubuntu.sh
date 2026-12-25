#!/usr/bin/env bash
set -euo pipefail

# Idempotent deployment script for IELTSLingo on the existing Alibaba Cloud ECS (Ubuntu).
# Coexists cleanly with Sichuan Mahjong at http://<server-ip>/ielts/ using zero extra ports or cost!

APP_DIR=/opt/ieltslingo
PORT=8788
BASE_PATH=/ielts
REPO_URL=https://github.com/lchyyds/ielts-lingo.git

if [ ! -d "$APP_DIR/.git" ]; then
  git clone --depth 1 "$REPO_URL" "$APP_DIR"
else
  git -C "$APP_DIR" pull --ff-only origin main
fi

mkdir -p "$APP_DIR/data"
chmod 700 "$APP_DIR/data"
[ -f "$APP_DIR/data/ieltslingo.sqlite" ] && chmod 600 "$APP_DIR/data/ieltslingo.sqlite"

# 1. Ensure Node.js >= 22 (provides built-in node:sqlite with zero npm backend deps)
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d'.' -f1 | tr -d 'v')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi

# 2. Build frontend with VITE_BASE=/ielts/ (skip if caller already uploaded prebuilt dist/)
cd "$APP_DIR"
if [ "${SKIP_BUILD:-0}" != "1" ]; then
  if [ ! -d node_modules ]; then
    npm ci --registry=https://registry.npmmirror.com || npm ci
  fi
  VITE_BASE="${BASE_PATH}/" NODE_OPTIONS=--max-old-space-size=1024 npm run build
fi

# 3. Systemd service (auto-restart, listens only on 127.0.0.1:8788)
cat >/etc/systemd/system/ieltslingo.service <<EOF
[Unit]
Description=IELTSLingo (Node.js 24 + SQLite + Cloud Sync)
After=network.target

[Service]
Type=simple
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=PORT=$PORT
Environment=HOST=127.0.0.1
Environment=BASE_PATH=$BASE_PATH
Environment=DB_PATH=$APP_DIR/data/ieltslingo.sqlite
ExecStart=/usr/bin/node $APP_DIR/server/index.mjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable ieltslingo
systemctl restart ieltslingo

# 4. Mount /ielts/ cleanly inside existing Sichuan Mahjong Nginx server block (preserving all 0-cost defenses)
SCMJ_SITE=/etc/nginx/sites-available/sichuan-mahjong
if [ -f "$SCMJ_SITE" ]; then
  python3 - "$SCMJ_SITE" "$PORT" <<'PY'
import re, sys, pathlib

site_path = pathlib.Path(sys.argv[1])
port = sys.argv[2]
content = site_path.read_text(encoding='utf-8')

block = f"""    # IELTSLINGO_BEGIN
    location = /ielts {{
        return 301 /ielts/;
    }}

    location = /ielts/api/auth/login {{
        limit_conn scmj_conn 40;
        limit_req zone=scmj_auth burst=10 nodelay;
        proxy_pass http://127.0.0.1:{port};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 20s;
    }}

    location = /ielts/api/auth/register {{
        limit_conn scmj_conn 40;
        limit_req zone=scmj_auth burst=10 nodelay;
        proxy_pass http://127.0.0.1:{port};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 20s;
    }}

    location ^~ /ielts/api/progress {{
        client_max_body_size 3m;
        limit_conn scmj_conn 40;
        limit_req zone=scmj_api burst=20 nodelay;
        proxy_pass http://127.0.0.1:{port};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
    }}

    location ^~ /ielts/api/ {{
        limit_conn scmj_conn 40;
        limit_req zone=scmj_api burst=20 nodelay;
        proxy_pass http://127.0.0.1:{port};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
    }}

    location ^~ /ielts/ {{
        limit_conn scmj_conn 40;
        limit_req zone=scmj_site burst=40 nodelay;
        proxy_pass http://127.0.0.1:{port};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
    }}
    # IELTSLINGO_END"""

pattern = re.compile(r"\s*# IELTSLINGO_BEGIN.*?# IELTSLINGO_END", re.S)
if pattern.search(content):
    updated = pattern.sub("\n\n" + block, content, count=1)
else:
    idx = content.rfind("location / {")
    if idx == -1:
        raise SystemExit("Could not find 'location / {' anchor in " + str(site_path))
    updated = content[:idx] + block + "\n\n    " + content[idx:]

site_path.write_text(updated, encoding='utf-8')
print("Patched Nginx site:", site_path)
PY
else
  cat >/etc/nginx/sites-available/ieltslingo <<EOF
server {
    listen 80;
    server_name _;
    server_tokens off;
    client_max_body_size 3m;

    location = /ielts {
        return 301 /ielts/;
    }

    location ^~ /ielts/ {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 30s;
    }
}
EOF
  ln -sf /etc/nginx/sites-available/ieltslingo /etc/nginx/sites-enabled/ieltslingo
fi

nginx -t && systemctl reload nginx

# 5. Automated daily SQLite backup at 03:30 (zero extra packages, uses Node.js 24 built-in node:sqlite, retains 14 days)
mkdir -p "$APP_DIR/backup"
chmod 700 "$APP_DIR/backup"
cat >/usr/local/bin/ieltslingo-backup.sh <<EOF
#!/usr/bin/env bash
set -euo pipefail
DB="$APP_DIR/data/ieltslingo.sqlite"
OUT_DIR="$APP_DIR/backup"
mkdir -p "\$OUT_DIR"
chmod 700 "\$OUT_DIR"
if [ ! -f "\$DB" ]; then exit 0; fi
STAMP=\$(date +%Y-%m-%d)
OUT="\$OUT_DIR/ieltslingo-\$STAMP.sqlite"
rm -f "\$OUT"
/usr/bin/node -e "const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(process.argv[1]); db.exec(\"VACUUM INTO '\" + process.argv[2].replace(/'/g, \"''\") + \"'\"); db.close();" "\$DB" "\$OUT"
chmod 600 "\$OUT"
find "\$OUT_DIR" -name 'ieltslingo-*.sqlite' -type f -mtime +14 -delete
EOF
chmod 755 /usr/local/bin/ieltslingo-backup.sh
echo "30 3 * * * root /usr/local/bin/ieltslingo-backup.sh" >/etc/cron.d/ieltslingo-backup
chmod 644 /etc/cron.d/ieltslingo-backup
/usr/local/bin/ieltslingo-backup.sh || true

sleep 1
curl -fsS "http://127.0.0.1:$PORT$BASE_PATH/api/health"
echo ""
echo "IELTSLingo deployed cleanly at http://<server-ip>$BASE_PATH/"
