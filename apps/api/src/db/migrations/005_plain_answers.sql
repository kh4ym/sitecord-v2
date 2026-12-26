-- A contractor can set a house up for its owner and hand it over. An owner can say they won't use an inspector.
ALTER TABLE houses
  ADD COLUMN for_client boolean NOT NULL DEFAULT false,
  ADD COLUMN skip_inspector boolean NOT NULL DEFAULT false
--;;
ALTER TABLE invites
  DROP CONSTRAINT invites_role_check,
  ADD CONSTRAINT invites_role_check CHECK (role IN ('OWNER', 'LOCAL_REP', 'CONTRACTOR', 'SUPERVISOR', 'INSPECTOR'))
--;;
ALTER TABLE joins
  DROP CONSTRAINT joins_role_check,
  ADD CONSTRAINT joins_role_check CHECK (role IN ('OWNER', 'LOCAL_REP', 'CONTRACTOR', 'SUPERVISOR', 'INSPECTOR'))
--;;
-- Why a cost was declined, and the agreed extra it pays for, if any.
ALTER TABLE costs
  ADD COLUMN note text,
  ADD COLUMN request_id uuid REFERENCES requests(id)
--;;
CREATE INDEX costs_request ON costs (request_id) WHERE request_id IS NOT NULL
--;;
ALTER TABLE updates ADD COLUMN edited_at timestamptz
