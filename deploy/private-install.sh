#!/usr/bin/env bash
# First installation only. Run as ubuntu from the unpacked source directory.
set -euo pipefail
app=/opt/examshield
data=/var/lib/examshield
unit=/etc/systemd/system/examshield.service
test -f deploy/examshield.service
test -x /usr/bin/node
if sudo test -e "$app" || sudo test -e "$data" || sudo test -e "$unit" || id examshield >/dev/null 2>&1 || ss -Hltn 'sport = :3100' | grep -q .; then
  echo "ExamShield paths, service account or port 3100 already in use. Stopping."
  exit 1
fi
sudo useradd --system --create-home --home-dir "$data" --shell /usr/sbin/nologin examshield
sudo chmod 700 "$data"
sudo install -d -m 750 -o examshield -g examshield "$app"
sudo cp -R app lib components prisma package.json package-lock.json next.config.mjs postcss.config.js tailwind.config.js tsconfig.json "$app/"
sudo chown -R examshield:examshield "$app"
sudo -u examshield -H bash -eu <<'SETUP'
umask 077
cd /opt/examshield
cat >.env <<ENV
DATABASE_URL=file:/var/lib/examshield/portal.db
NEXTAUTH_URL=http://localhost:3100
NEXTAUTH_SECRET=$(openssl rand -hex 32)
DEMO_PASSWORD=$(openssl rand -hex 12)
LAB_PASSWORD=$(openssl rand -hex 32)
TRUST_PROXY=false
ENV
touch /var/lib/examshield/portal.db
SETUP
# Bound build memory and CPU so the existing service retains capacity.
sudo systemd-run --wait --pipe --collect --uid=examshield --working-directory="$app" \
  -p MemoryMax=900M -p CPUQuota=100% --setenv=HOME="$data" \
  --setenv=NEXT_TELEMETRY_DISABLED=1 /bin/bash -ec '
  npm ci --no-audit --no-fund
  node_modules/.bin/prisma db push
  npm run seed
  npm run build'
sed 's/3000/3100/g' deploy/examshield.service | sudo tee "$unit" >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable --now examshield.service
curl --retry 10 --retry-connrefused --retry-delay 1 -fsS http://127.0.0.1:3100/ -o /dev/null
echo "ExamShield answered on loopback port 3100."
