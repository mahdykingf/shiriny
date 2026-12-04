#!/usr/bin/env bash
# پشتیبان‌گیری روزانه از دیتابیس. نصب خودکار:
#   chmod +x /var/www/shayesteh/deploy/backup-db.sh
#   (crontab -l 2>/dev/null; echo "30 3 * * * /var/www/shayesteh/deploy/backup-db.sh") | crontab -
# بعد حتماً گاهی فایل‌های /var/backups/shayesteh را روی کامپیوتر خودتان هم دانلود کنید.
set -euo pipefail
DIR=/var/backups/shayesteh
mkdir -p "$DIR"
sudo -u postgres pg_dump shayesteh | gzip > "$DIR/shayesteh-$(date +%F).sql.gz"
find "$DIR" -name '*.sql.gz' -mtime +14 -delete
