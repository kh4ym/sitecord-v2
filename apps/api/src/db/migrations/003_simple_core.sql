-- The everyday parts: steps, updates, costs, requests and people joining.
-- Who runs the work no longer needs asking: owners can do everything, and a contractor either exists or doesn't.
ALTER TABLE houses DROP COLUMN self_managed, ADD COLUMN percent int NOT NULL DEFAULT 0 CHECK (percent BETWEEN 0 AND 100)
--;;
CREATE TABLE tasks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id     uuid NOT NULL REFERENCES houses(id),
  stage        text NOT NULL,
  title        text NOT NULL,
  sort         int NOT NULL,
  needs_check  boolean NOT NULL DEFAULT false,
  done_at      timestamptz,
  done_by      uuid REFERENCES users(id),
  passed       boolean,
  check_note   text,
  checked_by   uuid REFERENCES users(id),
  removed_at   timestamptz
)
--;;
CREATE INDEX tasks_house ON tasks (house_id) WHERE removed_at IS NULL
--;;
CREATE TABLE updates (
  id          uuid PRIMARY KEY,
  house_id    uuid NOT NULL REFERENCES houses(id),
  author_id   uuid NOT NULL REFERENCES users(id),
  body        text NOT NULL,
  workers     int,
  finished    text[] NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE INDEX updates_house ON updates (house_id, created_at DESC)
--;;
CREATE TABLE costs (
  id            uuid PRIMARY KEY,
  house_id      uuid NOT NULL REFERENCES houses(id),
  what          text NOT NULL,
  category      text NOT NULL CHECK (category IN ('MATERIALS', 'LABOUR', 'CONTRACTOR', 'OTHER')),
  amount_paisa  bigint NOT NULL CHECK (amount_paisa > 0),
  spent_on      date NOT NULL,
  status        text NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'DECLINED')),
  added_by      uuid NOT NULL REFERENCES users(id),
  decided_by    uuid REFERENCES users(id),
  decided_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE INDEX costs_house ON costs (house_id, spent_on DESC)
--;;
CREATE TABLE requests (
  id            uuid PRIMARY KEY,
  house_id      uuid NOT NULL REFERENCES houses(id),
  kind          text NOT NULL CHECK (kind IN ('QUESTION', 'APPROVAL', 'PROBLEM')),
  title         text NOT NULL,
  body          text NOT NULL,
  amount_paisa  bigint CHECK (amount_paisa > 0),
  status        text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'APPROVED', 'DECLINED', 'DONE')),
  author_id     uuid NOT NULL REFERENCES users(id),
  decided_by    uuid REFERENCES users(id),
  decided_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE INDEX requests_house ON requests (house_id, created_at DESC)
--;;
CREATE TABLE request_messages (
  id          uuid PRIMARY KEY,
  request_id  uuid NOT NULL REFERENCES requests(id),
  author_id   uuid NOT NULL REFERENCES users(id),
  body        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE INDEX request_messages_request ON request_messages (request_id, created_at)
--;;
-- Photos are shrunk on the phone first, then kept here, so one database backup holds everything.
CREATE TABLE photos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id     uuid NOT NULL REFERENCES houses(id),
  uploaded_by  uuid NOT NULL REFERENCES users(id),
  mime         text NOT NULL,
  bytes        bytea NOT NULL,
  update_id    uuid REFERENCES updates(id),
  cost_id      uuid REFERENCES costs(id),
  request_id   uuid REFERENCES requests(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(update_id, cost_id, request_id) <= 1)
)
--;;
CREATE INDEX photos_update ON photos (update_id) WHERE update_id IS NOT NULL
--;;
CREATE INDEX photos_cost ON photos (cost_id) WHERE cost_id IS NOT NULL
--;;
CREATE INDEX photos_request ON photos (request_id) WHERE request_id IS NOT NULL
--;;
CREATE INDEX photos_loose ON photos (created_at) WHERE update_id IS NULL AND cost_id IS NULL AND request_id IS NULL
--;;
-- An invite link only lets someone ask to join; the owner still has to say yes.
CREATE TABLE invites (
  token       text PRIMARY KEY,
  house_id    uuid NOT NULL REFERENCES houses(id),
  role        text NOT NULL CHECK (role IN ('LOCAL_REP', 'CONTRACTOR', 'SUPERVISOR', 'INSPECTOR')),
  created_by  uuid NOT NULL REFERENCES users(id),
  expires_at  timestamptz NOT NULL
)
--;;
CREATE TABLE joins (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id    uuid NOT NULL REFERENCES houses(id),
  user_id     uuid NOT NULL REFERENCES users(id),
  role        text NOT NULL CHECK (role IN ('LOCAL_REP', 'CONTRACTOR', 'SUPERVISOR', 'INSPECTOR')),
  awaiting    text NOT NULL CHECK (awaiting IN ('OWNER', 'PERSON')),
  note        text,
  status      text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'DECLINED')),
  created_at  timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE UNIQUE INDEX joins_pending ON joins (house_id, user_id) WHERE status = 'PENDING'
--;;
CREATE TABLE inspectors (
  user_id    uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  city       text NOT NULL,
  years      int NOT NULL,
  fee_paisa  bigint NOT NULL,
  licence    text NOT NULL,
  about      text NOT NULL,
  listed     boolean NOT NULL DEFAULT true
)
--;;
-- The permanent history. Rows can be added, never changed or removed.
CREATE TABLE events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  house_id    uuid NOT NULL REFERENCES houses(id),
  actor_id    uuid NOT NULL REFERENCES users(id),
  text        text NOT NULL,
  about_money boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
)
--;;
CREATE INDEX events_house ON events (house_id, id DESC)
--;;
CREATE FUNCTION events_are_permanent() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'history cannot be changed'; END $$ LANGUAGE plpgsql
--;;
CREATE TRIGGER events_permanent BEFORE UPDATE OR DELETE OR TRUNCATE ON events FOR EACH STATEMENT EXECUTE FUNCTION events_are_permanent()
