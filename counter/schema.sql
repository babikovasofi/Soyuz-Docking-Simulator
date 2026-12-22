CREATE TABLE IF NOT EXISTS daily_views (
  day TEXT PRIMARY KEY NOT NULL,
  views INTEGER NOT NULL
);

-- Даты и границы суток рассчитываются по московскому времени.
CREATE VIEW IF NOT EXISTS summary AS
SELECT
  COALESCE(SUM(views) FILTER (WHERE day = date('now', '+3 hours')), 0) AS today,
  COALESCE(SUM(views) FILTER (WHERE day = date('now', '+3 hours', '-1 day')), 0) AS yesterday,
  COALESCE(SUM(views) FILTER (WHERE day >= date('now', '+3 hours', '-6 days')), 0) AS last_7_days,
  COALESCE(SUM(views) FILTER (WHERE day >= date('now', '+3 hours', 'start of month')), 0) AS this_month,
  COALESCE(SUM(views), 0) AS total
FROM daily_views;
