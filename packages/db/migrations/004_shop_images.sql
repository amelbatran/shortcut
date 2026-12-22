-- A salon's profile picture (logo), cover photo and service photos. Kept in Postgres, already
-- resized to WebP, so there is no separate file store to run. A new upload is a
-- new row, so image URLs never change and can be cached for good.
CREATE TABLE images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('logo', 'cover', 'service')),
  content_type text NOT NULL,
  width int NOT NULL,
  height int NOT NULL,
  data bytea NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX images_shop ON images (shop_id);

ALTER TABLE shops
  ADD COLUMN logo_image_id uuid REFERENCES images(id) ON DELETE SET NULL,
  ADD COLUMN cover_image_id uuid REFERENCES images(id) ON DELETE SET NULL;

ALTER TABLE services ADD COLUMN image_id uuid REFERENCES images(id) ON DELETE SET NULL;
