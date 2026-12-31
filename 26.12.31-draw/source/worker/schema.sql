CREATE TABLE IF NOT EXISTS drawings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  country TEXT NOT NULL,      -- the country drawn
  score INTEGER NOT NULL,
  visitor TEXT NOT NULL,      -- two-letter country the visit came from
  at INTEGER NOT NULL,        -- ms
  fit TEXT NOT NULL,          -- [s, tx, ty]: outline frame -> the screen it was drawn on
  points TEXT NOT NULL        -- [[x, y, t]] in the outline's frame
);
CREATE INDEX IF NOT EXISTS by_country ON drawings (country, score);
