-- A house can be added with only its plot, floors and city. The rest is filled in when ready.
ALTER TABLE houses
  ADD COLUMN budget_paisa bigint CHECK (budget_paisa > 0),
  ADD COLUMN site_lat double precision CHECK (site_lat BETWEEN -90 AND 90),
  ADD COLUMN site_lng double precision CHECK (site_lng BETWEEN -180 AND 180),
  ADD COLUMN start_set boolean NOT NULL DEFAULT false,
  ADD COLUMN setup_hidden boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT houses_site_whole CHECK ((site_lat IS NULL) = (site_lng IS NULL)),
  -- NULL means the owner hasn't said who runs the work yet.
  ALTER COLUMN self_managed DROP NOT NULL,
  ALTER COLUMN self_managed DROP DEFAULT
--;;
UPDATE houses SET start_set = true WHERE stage_index > 0 OR stage_progress > 0
