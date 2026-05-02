-- ============================================
--  DEVSPACE — schema.sql
--  Run once to set up the database:
--    psql -U postgres -d devspace -f schema.sql
-- ============================================

-- Users
CREATE TABLE IF NOT EXISTS users (
  id          SERIAL PRIMARY KEY,
  name        TEXT        NOT NULL,
  email       TEXT        NOT NULL UNIQUE,
  password    TEXT        NOT NULL,          -- bcrypt hash
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tasks (to-do list)
CREATE TABLE IF NOT EXISTS tasks (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text        TEXT        NOT NULL,
  priority    TEXT        NOT NULL DEFAULT 'mid' CHECK (priority IN ('high','mid','low')),
  done        BOOLEAN     NOT NULL DEFAULT FALSE,
  done_date   DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Events (exam / assignment tracker)
CREATE TABLE IF NOT EXISTS events (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT        NOT NULL,
  subject     TEXT,
  type        TEXT        NOT NULL DEFAULT 'exam' CHECK (type IN ('exam','assignment','quiz','project')),
  date        DATE        NOT NULL,
  priority    TEXT        NOT NULL DEFAULT 'mid' CHECK (priority IN ('high','mid','low')),
  done        BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Mood (one per user per day)
CREATE TABLE IF NOT EXISTS moods (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mood_date   DATE        NOT NULL,
  mood        TEXT        NOT NULL,
  UNIQUE (user_id, mood_date)
);

-- Pomodoro stats (one row per user per day)
CREATE TABLE IF NOT EXISTS pomo_stats (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stat_date   DATE        NOT NULL,
  sessions    INTEGER     NOT NULL DEFAULT 0,
  focus_min   INTEGER     NOT NULL DEFAULT 0,
  breaks      INTEGER     NOT NULL DEFAULT 0,
  UNIQUE (user_id, stat_date)
);

-- Indexes for common lookups
CREATE INDEX IF NOT EXISTS idx_tasks_user   ON tasks  (user_id);
CREATE INDEX IF NOT EXISTS idx_events_user  ON events (user_id);
CREATE INDEX IF NOT EXISTS idx_moods_user   ON moods  (user_id, mood_date);
CREATE INDEX IF NOT EXISTS idx_pomo_user    ON pomo_stats (user_id, stat_date);