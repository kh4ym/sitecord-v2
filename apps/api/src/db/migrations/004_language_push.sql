ALTER TABLE users ADD COLUMN language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ur'))
--;;
-- The template and its parts, so each reader sees the sentence in their own language.
ALTER TABLE notifications ADD COLUMN msg jsonb
--;;
ALTER TABLE events ADD COLUMN msg jsonb
--;;
-- Set when an update was written without a signal and sent later.
ALTER TABLE updates ADD COLUMN written_at timestamptz
--;;
-- Devices that asked for alerts. Tied to the session, so signing out stops them.
CREATE TABLE push_devices (
  endpoint      text PRIMARY KEY,
  session_hash  text NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
  p256dh        text NOT NULL,
  auth          text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE INDEX push_devices_session ON push_devices (session_hash)
--;;
CREATE TABLE settings (
  name   text PRIMARY KEY,
  value  jsonb NOT NULL
)
