-- پشتیبانی: کارشناسان (با وضعیت حضور)، تیکت/گفتگوی زنده و پیام‌ها.
-- این جدول‌ها در lib/db.ts هم خودکار ساخته می‌شوند؛ اجرای دستی این فایل در Neon SQL Editor اختیاری است.
CREATE TABLE IF NOT EXISTS support_agents (
  id text PRIMARY KEY,
  name text NOT NULL,
  title text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT '#e23b4e',
  status text NOT NULL DEFAULT 'offline' CHECK (status IN ('online', 'away', 'offline')),
  last_seen timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  channel text NOT NULL CHECK (channel IN ('chat', 'ticket')),
  name text NOT NULL,
  phone text NOT NULL,
  subject text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'other',
  order_code text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  token_hash text NOT NULL,
  assigned_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON support_tickets (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_phone_idx ON support_tickets (phone);

CREATE TABLE IF NOT EXISTS support_messages (
  id bigserial PRIMARY KEY,
  ticket_id text NOT NULL,
  sender text NOT NULL CHECK (sender IN ('customer', 'agent', 'system')),
  agent_id text,
  agent_name text,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_messages_ticket_idx ON support_messages (ticket_id, id);
