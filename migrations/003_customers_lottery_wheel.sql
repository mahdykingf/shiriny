-- مشتریان، قرعه‌کشی زنده و گردونه شانس (به‌صورت خودکار هم در lib/db.ts ساخته می‌شود)
CREATE TABLE IF NOT EXISTS customers (
  phone text PRIMARY KEY,
  name text NOT NULL,
  registered boolean NOT NULL DEFAULT false,
  terms_accepted_at timestamptz,
  sms_consent boolean NOT NULL DEFAULT false,
  sms_consent_at timestamptz,
  source text NOT NULL DEFAULT 'register',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customers_created_idx ON customers (created_at DESC);

CREATE TABLE IF NOT EXISTS lottery_draws (
  id text PRIMARY KEY,
  title text NOT NULL,
  prize text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'drawn', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  drawn_at timestamptz,
  reveal_at timestamptz,
  winner_phone text,
  winner_name text
);
CREATE TABLE IF NOT EXISTS lottery_entries (
  draw_id text NOT NULL,
  phone text NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (draw_id, phone)
);

CREATE TABLE IF NOT EXISTS wheel_settings (key text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS wheel_spins (
  id bigserial PRIMARY KEY,
  campaign text NOT NULL,
  phone text NOT NULL,
  name text NOT NULL,
  prize_id text NOT NULL,
  label text NOT NULL,
  kind text NOT NULL,
  promo_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign, phone)
);
CREATE INDEX IF NOT EXISTS wheel_spins_recent_idx ON wheel_spins (created_at DESC);
