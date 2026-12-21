-- Launch decisions of 16 Dec 2026: Cairo first, one calendar per person across
-- shops, a monthly fee per shop after a free period, Arabic and English.

-- 1. One calendar per person. A booking records the person behind the barber
-- profile, so the same person can never be booked twice at the same time, even
-- at two different shops.
ALTER TABLE bookings ADD COLUMN barber_user_id uuid REFERENCES users(id) ON DELETE SET NULL;

CREATE FUNCTION bookings_set_barber_user() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.barber_user_id := (SELECT user_id FROM barbers WHERE id = NEW.barber_id);
  RETURN NEW;
END $$;

CREATE TRIGGER bookings_barber_user
  BEFORE INSERT OR UPDATE OF barber_id ON bookings
  FOR EACH ROW EXECUTE FUNCTION bookings_set_barber_user();

-- When a profile is linked to (or unlinked from) a person, upcoming bookings
-- follow. A clash with the person's bookings elsewhere makes the link fail.
CREATE FUNCTION barbers_sync_bookings() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE bookings SET barber_user_id = NEW.user_id
  WHERE barber_id = NEW.id AND blocked_until > now() AND status IN ('pending', 'confirmed');
  RETURN NEW;
END $$;

CREATE TRIGGER barbers_user_link
  AFTER UPDATE OF user_id ON barbers
  FOR EACH ROW WHEN (OLD.user_id IS DISTINCT FROM NEW.user_id)
  EXECUTE FUNCTION barbers_sync_bookings();

UPDATE bookings bk SET barber_user_id = b.user_id FROM barbers b
WHERE b.id = bk.barber_id AND bk.blocked_until > now() AND bk.status IN ('pending', 'confirmed');

ALTER TABLE bookings ADD CONSTRAINT bookings_person_no_overlap EXCLUDE USING gist (
  barber_user_id WITH =,
  tstzrange(starts_at, blocked_until) WITH &&
) WHERE (status IN ('pending', 'confirmed') AND barber_user_id IS NOT NULL);
CREATE INDEX bookings_barber_user_idx ON bookings (barber_user_id, starts_at) WHERE barber_user_id IS NOT NULL;

-- An invite whose profile could not be linked yet (clashing bookings).
ALTER TABLE staff_invites ADD COLUMN last_error text NOT NULL DEFAULT '';

-- 2. Cairo defaults and shop billing: free trial, then a flat monthly fee
-- recorded by an admin. No per-booking commission.
ALTER TABLE shops ALTER COLUMN country SET DEFAULT 'EG';
ALTER TABLE shops ALTER COLUMN currency SET DEFAULT 'EGP';
ALTER TABLE shops ALTER COLUMN timezone SET DEFAULT 'Africa/Cairo';
ALTER TABLE shops DROP COLUMN commission_bps;
ALTER TABLE shops ADD COLUMN approved_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE shops ADD COLUMN trial_ends_at timestamptz;
ALTER TABLE shops ADD COLUMN monthly_fee_cents int NOT NULL DEFAULT 0 CHECK (monthly_fee_cents >= 0);
ALTER TABLE shops ADD COLUMN paid_through date;

CREATE TABLE shop_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  amount_cents int NOT NULL CHECK (amount_cents >= 0),
  currency char(3) NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  note text NOT NULL DEFAULT '',
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_end > period_start)
);
CREATE INDEX shop_payments_shop_idx ON shop_payments (shop_id, period_end DESC);

-- 3. Language for texts and the app.
ALTER TABLE users ADD COLUMN locale text NOT NULL DEFAULT 'ar' CHECK (locale IN ('ar', 'en'));
