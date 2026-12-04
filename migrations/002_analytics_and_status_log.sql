-- اجرای دستی اختیاری: lib/db.ts همین جدول‌ها را در اولین اتصال خودکار می‌سازد (CREATE ... IF NOT EXISTS).
-- Neon SQL Editor → Run.  این مهاجرت idempotent است و داده‌ای را تغییر نمی‌دهد.

CREATE TABLE IF NOT EXISTS analytics_events (
  id          bigserial   PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT now(),
  visitor_id  text        NOT NULL,            -- UUID تصادفی مرورگر (localStorage)، بدون هیچ اطلاعات شخصی
  session_id  text        NOT NULL,            -- UUID تصادفی هر نشست (sessionStorage)
  event       text        NOT NULL CHECK (event IN ('page_view','product_view','add_to_cart','remove_from_cart','checkout_start','studio_start','order_placed')),
  product_id  text,
  qty         integer,
  value       bigint      NOT NULL DEFAULT 0,  -- مبلغ تومانی؛ همیشه سمت سرور از قیمت دیتابیس محاسبه می‌شود (نه از کلاینت)
  path        text
);
CREATE INDEX IF NOT EXISTS analytics_events_at_idx      ON analytics_events (at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_session_idx ON analytics_events (session_id, at);
CREATE INDEX IF NOT EXISTS analytics_events_event_idx   ON analytics_events (event, at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_visitor_idx ON analytics_events (visitor_id, at);

CREATE TABLE IF NOT EXISTS order_status_log (
  id        bigserial   PRIMARY KEY,
  order_id  text        NOT NULL,
  status    text        NOT NULL,
  at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_status_log_order_idx ON order_status_log (order_id, at);
CREATE INDEX IF NOT EXISTS orders_status_idx          ON orders (status);

-- (اختیاری) پشتیبان‌گیری وضعیت اولیهٔ سفارش‌های موجود تا میانگین زمان تحویل برای آن‌ها هم محاسبه شود:
INSERT INTO order_status_log (order_id, status, at)
SELECT id, 'pending', created_at FROM orders o
WHERE NOT EXISTS (SELECT 1 FROM order_status_log l WHERE l.order_id = o.id);
