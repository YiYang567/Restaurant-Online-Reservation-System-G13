CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS restaurant_tables (
  id          UUID PRIMARY KEY,
  capacity    INT  NOT NULL CHECK (capacity > 0),
  description TEXT NOT NULL DEFAULT '',
  active      BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS reservations (
  code          TEXT PRIMARY KEY,
  contact_email TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  party_size    INT  NOT NULL CHECK (party_size > 0),
  table_id      UUID NOT NULL REFERENCES restaurant_tables(id),
  start_at      TIMESTAMPTZ NOT NULL,
  end_at        TIMESTAMPTZ NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('Confirmed','Cancelled','Completed','NoShow')),
  CHECK (end_at > start_at),
  -- BR-2: Confirmed reservations of the same table must not overlap in time
  CONSTRAINT no_double_booking EXCLUDE USING gist (
    table_id WITH =,
    tstzrange(start_at, end_at) WITH &&
  ) WHERE (status = 'Confirmed')
);

CREATE INDEX IF NOT EXISTS reservations_start_at_idx ON reservations (start_at);