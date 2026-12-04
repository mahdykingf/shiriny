#!/usr/bin/env bash
# هر بار که فایل‌های سایت را عوض کردید (یا .env را ویرایش کردید) روی سرور اجرا کنید:
#   bash /var/www/shayesteh/deploy/update.sh
set -euo pipefail
cd /var/www/shayesteh
pnpm install --no-frozen-lockfile
pnpm build
chown -R www-data:www-data /var/www/shayesteh
systemctl restart shayesteh
sleep 5
curl -fsS http://127.0.0.1:3000/api/health && echo && echo "سایت بالاست ✅"
