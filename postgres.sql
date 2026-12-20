-- Private Express data. Never add this schema to the Supabase exposed schemas.
CREATE SCHEMA IF NOT EXISTS dar_app;
REVOKE ALL ON SCHEMA dar_app FROM PUBLIC;
SET LOCAL search_path TO dar_app;

CREATE OR REPLACE FUNCTION unixepoch() RETURNS bigint
LANGUAGE sql STABLE SET search_path TO pg_catalog AS $$ SELECT floor(extract(epoch FROM now()))::bigint $$;

CREATE TABLE IF NOT EXISTS users (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  first text NOT NULL, last text NOT NULL, phone text NOT NULL,
  email text UNIQUE NOT NULL, salt bytea NOT NULL, digest bytea NOT NULL, avatar bytea
);
CREATE TABLE IF NOT EXISTS sessions (
  token text PRIMARY KEY, uid integer NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
CREATE INDEX IF NOT EXISTS sessions_uid ON sessions(uid);
CREATE TABLE IF NOT EXISTS attempts (email text NOT NULL, at bigint NOT NULL);
CREATE INDEX IF NOT EXISTS attempts_email ON attempts(email,at);

CREATE TABLE IF NOT EXISTS listings (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner integer NOT NULL REFERENCES users(id), rented integer NOT NULL DEFAULT 0,
  details text NOT NULL
);
CREATE TABLE IF NOT EXISTS listing_photos (
  listing integer NOT NULL REFERENCES listings(id), position integer NOT NULL,
  jpeg bytea NOT NULL, PRIMARY KEY(listing,position)
);
-- The public listing ID also covers the bundled examples (0 through 5).
CREATE TABLE IF NOT EXISTS favorites (
  uid integer NOT NULL REFERENCES users(id) ON DELETE CASCADE, listing integer NOT NULL,
  PRIMARY KEY (uid, listing)
);
CREATE TABLE IF NOT EXISTS conversations (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing integer NOT NULL REFERENCES listings(id),
  renter integer NOT NULL REFERENCES users(id), UNIQUE(listing,renter)
);
CREATE TABLE IF NOT EXISTS messages (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversation integer NOT NULL REFERENCES conversations(id),
  sender integer NOT NULL REFERENCES users(id), body text NOT NULL,
  sent bigint NOT NULL DEFAULT unixepoch()
);
CREATE INDEX IF NOT EXISTS messages_thread ON messages(conversation,id);
CREATE INDEX IF NOT EXISTS conversations_renter ON conversations(renter);

CREATE TABLE IF NOT EXISTS push_devices (
  session text PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE, token text UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS push_jobs (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session text REFERENCES push_devices(session) ON DELETE CASCADE,
  message integer REFERENCES messages(id), due bigint DEFAULT unixepoch(),
  ticket text, attempts integer DEFAULT 0, UNIQUE(session,message)
);
CREATE INDEX IF NOT EXISTS push_due ON push_jobs(due);
CREATE OR REPLACE FUNCTION queue_recipient() RETURNS trigger
LANGUAGE plpgsql SET search_path TO dar_app AS $$
BEGIN
  INSERT INTO push_jobs(session,message)
    SELECT d.session, NEW.id FROM conversations c
    JOIN listings l ON l.id=c.listing
    JOIN sessions s ON s.uid=CASE WHEN NEW.sender=l.owner THEN c.renter ELSE l.owner END
    JOIN push_devices d ON d.session=s.token
    WHERE c.id=NEW.conversation AND s.expires>unixepoch();
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER notify_recipient AFTER INSERT ON messages
FOR EACH ROW EXECUTE FUNCTION queue_recipient();
