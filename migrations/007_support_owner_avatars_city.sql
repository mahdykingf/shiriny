-- v7: (۱) هر همکار فقط کارشناس پشتیبانی «خودش» را می‌بیند/ویرایش می‌کند؛ (۲) عکس/آواتار پروفایل مشتری (WebP)؛ (۳) شهر مشتری
-- (به‌صورت خودکار هم در lib/db.ts ساخته می‌شود؛ اجرای دستی لازم نیست و چندبارهٔ آن بی‌خطر است)
ALTER TABLE support_agents ADD COLUMN IF NOT EXISTS staff_username text;
CREATE UNIQUE INDEX IF NOT EXISTS support_agents_staff_idx ON support_agents (staff_username) WHERE staff_username IS NOT NULL;

ALTER TABLE customers ADD COLUMN IF NOT EXISTS avatar_icon text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS city text;

CREATE TABLE IF NOT EXISTS customer_avatars (
  phone text PRIMARY KEY,
  mime text NOT NULL DEFAULT 'image/webp',
  b64 text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
