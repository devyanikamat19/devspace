'use strict';
process.env.DB_HOST     = 'localhost';
process.env.DB_PORT     = '5432';
process.env.DB_NAME     = 'devspace';
process.env.DB_USER     = 'postgres';
process.env.DB_PASSWORD = 'Dev190906';
process.env.JWT_SECRET  = 'devspace_super_secret_19';
process.env.PORT        = '3000';

const express      = require('express');
const { Pool }     = require('pg');
const bcrypt       = require('bcrypt');
const jwt          = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const cors         = require('cors');
const path         = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET   = process.env.JWT_SECRET || 'devspace_dev_secret_change_in_prod';
const SALT_ROUNDS  = 12;
const COOKIE_NAME  = 'devspace_token';

// ── PostgreSQL pool ──────────────────────────────────────────────────────────
const pool = new Pool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME     || 'devspace',
  user:     process.env.DB_USER     || 'postgres',
  password: process.env.DB_PASSWORD || '',
});

pool.on('error', (err) => console.error('PostgreSQL pool error:', err));

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());
app.use(cookieParser());
app.use(cors({
  origin: true,
  credentials: true,
}));

// Serve all static frontend files from this directory
app.use(express.static(path.join(__dirname)));

// ── JWT helpers ──────────────────────────────────────────────────────────────
function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name },
    JWT_SECRET,
    { expiresIn: '30d' }
  );
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure:   process.env.NODE_ENV === 'production',
    maxAge:   30 * 24 * 60 * 60 * 1000, // 30 days
  });
}

// ── Auth middleware ──────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const token = req.cookies[COOKIE_NAME];
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.clearCookie(COOKIE_NAME);
    return res.status(401).json({ error: 'Session expired' });
  }
}

// ── Validation helpers ───────────────────────────────────────────────────────
const PRIORITY_VALUES = ['high', 'mid', 'low'];
const EVENT_TYPES     = ['exam', 'assignment', 'quiz', 'project'];

function isValidPriority(p) { return PRIORITY_VALUES.includes(p); }
function isValidEventType(t) { return EVENT_TYPES.includes(t); }
function isValidDate(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }

// ═══════════════════════════════════════════════════════════════════════════════
//  AUTH ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/auth/register
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body || {};

  if (!name?.trim() || !email?.trim() || !password)
    return res.status(400).json({ error: 'Please fill in all fields.' });
  if (password.length < 8)
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ error: 'Please enter a valid email address.' });

  const emailKey = email.trim().toLowerCase();

  try {
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [emailKey]);
    if (existing.rows.length > 0)
      return res.status(409).json({ error: 'An account with this email already exists.' });

    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    const result = await pool.query(
      'INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING id, name, email',
      [name.trim(), emailKey, hash]
    );
    const user  = result.rows[0];
    const token = signToken(user);
    setAuthCookie(res, token);
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email?.trim() || !password)
    return res.status(400).json({ error: 'Please fill in all fields.' });

  const emailKey = email.trim().toLowerCase();
  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [emailKey]);
    const user   = result.rows[0];
    if (!user)
      return res.status(401).json({ error: 'No account found with this email.' });

    const match = await bcrypt.compare(password, user.password);
    if (!match)
      return res.status(401).json({ error: 'Incorrect password. Please try again.' });

    const token = signToken(user);
    setAuthCookie(res, token);
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

// POST /api/auth/logout
app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
});

// GET /api/auth/me
app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: { id: req.user.id, name: req.user.name, email: req.user.email } });
});

// ═══════════════════════════════════════════════════════════════════════════════
//  TASKS
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/tasks
app.get('/api/tasks', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at ASC',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load tasks.' });
  }
});

// POST /api/tasks
app.post('/api/tasks', requireAuth, async (req, res) => {
  const { text, priority = 'mid' } = req.body || {};
  if (!text?.trim())              return res.status(400).json({ error: 'Task text is required.' });
  if (!isValidPriority(priority)) return res.status(400).json({ error: 'Invalid priority.' });

  try {
    const result = await pool.query(
      'INSERT INTO tasks (user_id, text, priority) VALUES ($1, $2, $3) RETURNING *',
      [req.user.id, text.trim(), priority]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not create task.' });
  }
});

// PATCH /api/tasks/:id
app.patch('/api/tasks/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const { done, done_date, text, priority } = req.body || {};

  // Only update fields that were actually sent
  const updates = [];
  const values  = [];
  let   idx     = 1;

  if (done      !== undefined) { updates.push(`done = $${idx++}`);      values.push(done); }
  if (done_date !== undefined) { updates.push(`done_date = $${idx++}`); values.push(done_date || null); }
  if (text      !== undefined) { updates.push(`text = $${idx++}`);      values.push(text.trim()); }
  if (priority  !== undefined && isValidPriority(priority)) {
    updates.push(`priority = $${idx++}`); values.push(priority);
  }

  if (!updates.length) return res.status(400).json({ error: 'Nothing to update.' });

  values.push(id, req.user.id);
  try {
    const result = await pool.query(
      `UPDATE tasks SET ${updates.join(', ')} WHERE id = $${idx++} AND user_id = $${idx} RETURNING *`,
      values
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Task not found.' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not update task.' });
  }
});

// DELETE /api/tasks/:id
app.delete('/api/tasks/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  try {
    await pool.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not delete task.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  EVENTS (Exam & Assignment Tracker)
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/events
app.get('/api/events', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM events WHERE user_id = $1 ORDER BY date ASC',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load events.' });
  }
});

// POST /api/events
app.post('/api/events', requireAuth, async (req, res) => {
  const { title, subject, type = 'exam', date, priority = 'mid' } = req.body || {};
  if (!title?.trim())            return res.status(400).json({ error: 'Title is required.' });
  if (!isValidDate(date))        return res.status(400).json({ error: 'Valid date is required.' });
  if (!isValidEventType(type))   return res.status(400).json({ error: 'Invalid event type.' });
  if (!isValidPriority(priority))return res.status(400).json({ error: 'Invalid priority.' });

  try {
    const result = await pool.query(
      'INSERT INTO events (user_id, title, subject, type, date, priority) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
      [req.user.id, title.trim(), subject?.trim() || null, type, date, priority]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not create event.' });
  }
});

// PATCH /api/events/:id
app.patch('/api/events/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const { done } = req.body || {};

  try {
    const result = await pool.query(
      'UPDATE events SET done = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
      [Boolean(done), id, req.user.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Event not found.' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not update event.' });
  }
});

// DELETE /api/events/:id
app.delete('/api/events/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  try {
    await pool.query('DELETE FROM events WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not delete event.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  MOOD
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/mood/:date  (date = YYYY-MM-DD)
app.get('/api/mood/:date', requireAuth, async (req, res) => {
  const { date } = req.params;
  if (!isValidDate(date)) return res.status(400).json({ error: 'Invalid date.' });
  try {
    const result = await pool.query(
      'SELECT mood FROM moods WHERE user_id = $1 AND mood_date = $2',
      [req.user.id, date]
    );
    res.json({ mood: result.rows[0]?.mood || null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load mood.' });
  }
});

// PUT /api/mood/:date
app.put('/api/mood/:date', requireAuth, async (req, res) => {
  const { date } = req.params;
  const { mood } = req.body || {};
  if (!isValidDate(date)) return res.status(400).json({ error: 'Invalid date.' });
  if (!mood?.trim())      return res.status(400).json({ error: 'Mood is required.' });
  try {
    await pool.query(
      `INSERT INTO moods (user_id, mood_date, mood)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, mood_date) DO UPDATE SET mood = EXCLUDED.mood`,
      [req.user.id, date, mood.trim()]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save mood.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  POMODORO STATS
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/pomo/:date
app.get('/api/pomo/:date', requireAuth, async (req, res) => {
  const { date } = req.params;
  if (!isValidDate(date)) return res.status(400).json({ error: 'Invalid date.' });
  try {
    const result = await pool.query(
      'SELECT sessions, focus_min, breaks FROM pomo_stats WHERE user_id = $1 AND stat_date = $2',
      [req.user.id, date]
    );
    res.json(result.rows[0] || { sessions: 0, focus_min: 0, breaks: 0 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load pomodoro stats.' });
  }
});

// PUT /api/pomo/:date
app.put('/api/pomo/:date', requireAuth, async (req, res) => {
  const { date }                     = req.params;
  const { sessions, focus_min, breaks } = req.body || {};
  if (!isValidDate(date)) return res.status(400).json({ error: 'Invalid date.' });
  try {
    await pool.query(
      `INSERT INTO pomo_stats (user_id, stat_date, sessions, focus_min, breaks)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, stat_date)
       DO UPDATE SET sessions = EXCLUDED.sessions, focus_min = EXCLUDED.focus_min, breaks = EXCLUDED.breaks`,
      [req.user.id, date, Number(sessions) || 0, Number(focus_min) || 0, Number(breaks) || 0]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save pomodoro stats.' });
  }
});

// ── Catch-all: serve index.html for any non-API GET ──────────────────────────
app.get('/{*path}', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, 'index.html'));
  } else {
    res.status(404).json({ error: 'Not found.' });
  }
});

// ── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅  Devspace server running → http://localhost:${PORT}`);
  console.log(`    DB: ${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'devspace'}`);
});