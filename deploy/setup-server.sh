#!/usr/bin/env bash
# اجرا: روی سرور تازهٔ اوبونتو (۲۲.۰۴ یا ۲۴.۰۴) با کاربر root
#   bash setup-server.sh
# کارها: نصب Node.js 22، pnpm، PostgreSQL، Nginx، فایروال، ساخت دیتابیس و کاربر آن
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "با کاربر root اجرا کنید"; exit 1; }

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y curl ca-certificates gnupg openssl unzip nginx postgresql postgresql-contrib ufw certbot python3-certbot-nginx build-essential

# Node.js 22 (اگر nodesource از سرور شما باز نمی‌شود: apt-get install -y nodejs npm  یا از پشتیبانی هاست بخواهید)
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
npm install -g pnpm

# دیتابیس
DB_PASS="$(openssl rand -hex 16)"
if sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='shayesteh'" | grep -q 1; then
  echo "کاربر دیتابیس از قبل وجود دارد؛ رمز تغییر نکرد."
  DB_URL="(از قبل ساخته شده؛ رمز قبلی را استفاده کنید)"
else
  sudo -u postgres psql -c "CREATE USER shayesteh WITH PASSWORD '${DB_PASS}';"
  sudo -u postgres psql -c "CREATE DATABASE shayesteh OWNER shayesteh ENCODING 'UTF8';"
  DB_URL="postgresql://shayesteh:${DB_PASS}@127.0.0.1:5432/shayesteh"
fi

# فایروال: فقط SSH و وب
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

mkdir -p /var/www/shayesteh
echo
echo "================ تمام شد ================"
echo "این خط را در فایل .env سایت بگذارید (و جایی امن نگه دارید):"
echo "DATABASE_URL=${DB_URL}"
echo "${DB_URL}" > /root/database-url.txt && chmod 600 /root/database-url.txt
echo "(یک نسخه هم در /root/database-url.txt ذخیره شد)"
