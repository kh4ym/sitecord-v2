CREATE TABLE users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          text NOT NULL UNIQUE,
  name           text NOT NULL,
  password_hash  text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
)
--;;
-- Only a hash of the session token is stored, so a leaked database can't sign anyone in.
CREATE TABLE sessions (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent  text,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE INDEX sessions_user ON sessions (user_id)
--;;
CREATE TABLE houses (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name            text NOT NULL,
  area            text NOT NULL DEFAULT '',
  city            text NOT NULL,
  width_ft        int NOT NULL CHECK (width_ft BETWEEN 20 AND 80),
  depth_ft        int NOT NULL CHECK (depth_ft BETWEEN 30 AND 150),
  floors          int NOT NULL CHECK (floors BETWEEN 1 AND 5),
  self_managed    boolean NOT NULL DEFAULT false,
  stage_index     int NOT NULL DEFAULT 0 CHECK (stage_index BETWEEN 0 AND floors + 3),
  stage_progress  int NOT NULL DEFAULT 0 CHECK (stage_progress BETWEEN 0 AND 100),
  archived_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE TABLE house_members (
  house_id    uuid NOT NULL REFERENCES houses(id),
  user_id     uuid NOT NULL REFERENCES users(id),
  role        text NOT NULL CHECK (role IN ('OWNER', 'LOCAL_REP', 'CONTRACTOR', 'SUPERVISOR', 'INSPECTOR')),
  joined_at   timestamptz NOT NULL DEFAULT now(),
  removed_at  timestamptz,
  PRIMARY KEY (house_id, user_id)
)
--;;
CREATE INDEX house_members_user ON house_members (user_id) WHERE removed_at IS NULL
--;;
CREATE TABLE notifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  house_id    uuid REFERENCES houses(id),
  title       text NOT NULL,
  body        text,
  link        text,
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE INDEX notifications_user ON notifications (user_id, created_at DESC)
