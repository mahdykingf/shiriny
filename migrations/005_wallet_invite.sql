-- کیف پول، دفتر تراکنش و کد دعوت (به‌صورت خودکار هم در lib/db.ts ساخته می‌شود)
CREATE TABLE IF NOT EXISTS wallets (
  phone text PRIMARY KEY,
  balance bigint NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wallet_ledger (
  id bigserial PRIMARY KEY,
  phone text NOT NULL,
  delta bigint NOT NULL,
  reason text NOT NULL,
  ref text NOT NULL,
  note text NOT NULL DEFAULT '',
  by_admin text,
  balance_after bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (phone, reason, ref)
);
CREATE INDEX IF NOT EXISTS wallet_ledger_phone_idx ON wallet_ledger (phone, id DESC);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS invite_code text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS invited_by text;
CREATE UNIQUE INDEX IF NOT EXISTS customers_invite_code_idx ON customers (invite_code) WHERE invite_code IS NOT NULL;
