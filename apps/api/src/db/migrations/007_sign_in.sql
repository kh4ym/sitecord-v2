-- People can sign in with Google, so a password is optional, and an email is known to be theirs once they have proved it.
ALTER TABLE users
  ALTER COLUMN password_hash DROP NOT NULL,
  ADD COLUMN google_id text UNIQUE,
  ADD COLUMN verified_at timestamptz
--;;
-- A code sent by email, waiting to be typed in. A new account waits here too, and only exists once its email is proved.
CREATE TABLE email_codes (
  token_hash     text PRIMARY KEY,
  email          text NOT NULL,
  user_id        uuid REFERENCES users(id) ON DELETE CASCADE,
  name           text,
  password_hash  text,
  code_hash      text NOT NULL,
  tries          int NOT NULL DEFAULT 0,
  sends          int NOT NULL DEFAULT 1,
  sent_at        timestamptz NOT NULL DEFAULT now(),
  expires_at     timestamptz NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE INDEX email_codes_email ON email_codes (email, created_at)
--;;
CREATE TABLE password_resets (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE INDEX password_resets_user ON password_resets (user_id)
