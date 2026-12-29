-- A contractor has a trade. An overall contractor can be given only some of the work: scopes, or null for all of it.
ALTER TABLE house_members ADD COLUMN trade text, ADD COLUMN scopes text[]
--;;
ALTER TABLE invites ADD COLUMN trade text, ADD COLUMN scopes text[]
--;;
ALTER TABLE joins ADD COLUMN trade text, ADD COLUMN scopes text[]
--;;
UPDATE house_members SET trade = 'OVERALL' WHERE role = 'CONTRACTOR'
--;;
UPDATE invites SET trade = 'OVERALL' WHERE role = 'CONTRACTOR'
--;;
UPDATE joins SET trade = 'OVERALL' WHERE role = 'CONTRACTOR'
--;;
ALTER TABLE house_members ADD CONSTRAINT house_members_trade CHECK ((role = 'CONTRACTOR') = (trade IS NOT NULL) AND (scopes IS NULL OR trade = 'OVERALL'))
--;;
ALTER TABLE invites ADD CONSTRAINT invites_trade CHECK ((role = 'CONTRACTOR') = (trade IS NOT NULL) AND (scopes IS NULL OR trade = 'OVERALL'))
--;;
ALTER TABLE joins ADD CONSTRAINT joins_trade CHECK ((role = 'CONTRACTOR') = (trade IS NOT NULL) AND (scopes IS NULL OR trade = 'OVERALL'))
--;;
-- Every step belongs to one kind of work. Steps people added themselves are sorted by their words, and otherwise count as structure.
ALTER TABLE tasks ADD COLUMN trade text NOT NULL DEFAULT 'GREY'
--;;
UPDATE tasks SET trade = CASE
  WHEN stage = 'plans' THEN 'ARCHITECT'
  WHEN title IN ('Pipes and wiring in the walls', 'Bathrooms and kitchen') THEN 'PLUMBING'
  WHEN title = 'Lights and switches' THEN 'ELECTRICAL'
  WHEN title = 'Doors and windows' THEN 'WOODWORK'
  WHEN title = 'Floors and tiles' THEN 'FLOORING'
  WHEN title = 'Paint' THEN 'PAINT'
  WHEN title ILIKE 'Floor slab%' THEN 'GREY'
  WHEN title ~* '\mceiling' THEN 'CEILING'
  WHEN title ~* '\m(paint|polish)' THEN 'PAINT'
  WHEN title ~* '\m(wiring|wire|electric|light|solar|fan|switch)' THEN 'ELECTRICAL'
  WHEN title ~* '\m(pipe|plumb|bath|geyser|tap)' THEN 'PLUMBING'
  WHEN title ~* '\m(tile|marble|flooring)' THEN 'FLOORING'
  WHEN title ~* '\m(wood|door|cupboard|wardrobe|cabinet)' THEN 'WOODWORK'
  WHEN title ~* '\m(glass|window|glazing)' THEN 'GLAZING'
  WHEN title ~* '\m(garden|lawn|grass|plant)' THEN 'LANDSCAPE'
  WHEN title ~* '\m(interior|furniture|curtain|decor)' THEN 'INTERIOR'
  ELSE 'GREY' END
--;;
-- Which work an update is about. Null for general news, and for updates from before this.
ALTER TABLE updates ADD COLUMN trade text
