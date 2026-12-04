-- حساب همکاران و گزارش فعالیت‌ها (به‌صورت خودکار هم در lib/db.ts ساخته می‌شود)
CREATE TABLE IF NOT EXISTS staff (
  id text PRIMARY KEY,
  username text NOT NULL UNIQUE,
  display_name text NOT NULL,
  role text NOT NULL DEFAULT 'custom',
  role_label text NOT NULL DEFAULT '',
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  note text NOT NULL DEFAULT '',
  created_by text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);
CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  actor_kind text NOT NULL DEFAULT 'staff',
  action text NOT NULL,
  target text NOT NULL DEFAULT '',
  detail text NOT NULL DEFAULT '',
  ip text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS audit_log_id_idx ON audit_log (id DESC);
CREATE INDEX IF NOT EXISTS audit_log_actor_idx ON audit_log (actor, id DESC);
