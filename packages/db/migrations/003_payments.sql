-- Online payments through Paymob, Kashier or Geidea. The platform admin picks
-- the active gateway; the platform's merchant account collects, and shops are
-- paid out from their balance.

CREATE TABLE payment_gateways (
  id text PRIMARY KEY CHECK (id IN ('paymob', 'kashier', 'geidea')),
  mode text NOT NULL DEFAULT 'test' CHECK (mode IN ('test', 'live')),
  -- Non-secret settings (merchant id, public key, integration ids, region).
  public_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Secret settings, AES-256-GCM encrypted with PAYMENTS_ENCRYPTION_KEY.
  secrets_enc text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- At most one gateway takes payments at a time.
CREATE UNIQUE INDEX payment_gateways_one_active ON payment_gateways ((true)) WHERE is_active;

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose text NOT NULL CHECK (purpose IN ('booking', 'shop_fee')),
  booking_id uuid REFERENCES bookings(id) ON DELETE SET NULL,
  shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  gateway text NOT NULL,
  mode text NOT NULL,
  amount_cents int NOT NULL CHECK (amount_cents > 0),
  currency char(3) NOT NULL,
  -- For shop fees: how many months this pays for.
  months int CHECK (months BETWEEN 1 AND 12),
  status text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'paid', 'failed', 'expired', 'refunded', 'refund_failed')),
  refunded_cents int NOT NULL DEFAULT 0,
  -- The gateway's ids: transaction / order, needed for refunds.
  provider_txn_id text NOT NULL DEFAULT '',
  provider_order_id text NOT NULL DEFAULT '',
  checkout_url text NOT NULL DEFAULT '',
  -- Where to send the payer afterwards: 'web' or 'app'.
  return_to text NOT NULL DEFAULT 'web' CHECK (return_to IN ('web', 'app')),
  error text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_booking_idx ON payments (booking_id);
CREATE INDEX payments_shop_idx ON payments (shop_id, created_at DESC);

-- Every callback and return we receive, verified or not (audit trail).
CREATE TABLE payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid REFERENCES payments(id) ON DELETE CASCADE,
  gateway text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('webhook', 'return', 'refund', 'lookup')),
  verified boolean NOT NULL,
  outcome text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_events_payment_idx ON payment_events (payment_id, created_at);

-- Booking payment state. A booking that must be paid online holds its slot
-- (status pending) until hold_expires_at; unpaid holds are released.
ALTER TABLE bookings ADD COLUMN payment_status text NOT NULL DEFAULT 'none'
  CHECK (payment_status IN ('none', 'awaiting', 'paid', 'refunded'));
ALTER TABLE bookings ADD COLUMN paid_cents int NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN hold_expires_at timestamptz;
-- What the booking should become once paid (the shop's auto-confirm setting at booking time).
ALTER TABLE bookings ADD COLUMN status_after_payment text CHECK (status_after_payment IN ('pending', 'confirmed'));
CREATE INDEX bookings_hold_idx ON bookings (hold_expires_at) WHERE hold_expires_at IS NOT NULL;

-- Money paid out to shops from their online takings (recorded by an admin).
CREATE TABLE shop_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  amount_cents int NOT NULL CHECK (amount_cents > 0),
  currency char(3) NOT NULL,
  reference text NOT NULL DEFAULT '',
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX shop_payouts_shop_idx ON shop_payouts (shop_id, created_at DESC);

ALTER TABLE shop_payments ADD COLUMN payment_id uuid REFERENCES payments(id) ON DELETE SET NULL;
