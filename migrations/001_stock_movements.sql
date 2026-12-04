-- اجرای دستی اختیاری: lib/db.ts همین جدول را در اولین اتصال خودکار می‌سازد (CREATE ... IF NOT EXISTS).
-- Neon SQL Editor → Run.
CREATE TABLE IF NOT EXISTS stock_movements (
  id          bigserial PRIMARY KEY,
  order_id    text        NOT NULL,
  product_id  text        NOT NULL,
  delta       integer     NOT NULL,
  reason      text        NOT NULL CHECK (reason IN ('order_rejected', 'order_placed', 'manual')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, product_id, reason)   -- هر سفارش/محصول فقط یک‌بار موجودی برمی‌گرداند
);
CREATE INDEX IF NOT EXISTS stock_movements_product_idx ON stock_movements (product_id, created_at DESC);
