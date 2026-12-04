CREATE TABLE IF NOT EXISTS teaser_events (event_id TEXT PRIMARY KEY, event_type TEXT NOT NULL, prompt_id TEXT NOT NULL, variant TEXT NOT NULL, rating INTEGER, outcome TEXT, event_day TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS teaser_events_day ON teaser_events(event_day);
