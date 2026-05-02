/* ============================================
   DEVSPACE — script.js
   All data is fetched from / saved to the
   PostgreSQL-backed API. No localStorage for
   user data (theme preference still uses it).
   ============================================ */

/* ── Escape HTML ── */
function esc(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

/* ── Toast ── */
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3200);
}

/* ── API helper (re-uses auth.js cookie) ── */
async function api(method, path, body) {
  const opts = { method, credentials: 'include', headers: { 'Content-Type': 'application/json' } };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res  = await fetch(path, opts);
  if (res.status === 401) { window.location.href = 'auth.html'; throw new Error('Unauthenticated'); }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Server error');
  return data;
}

/* ── Today as YYYY-MM-DD ── */
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

/* ============================================
   MOOD TRACKER (index.html)
   ============================================ */
function initMood() {
  if (!document.querySelector('.mood-btn')) return;

  const today = todayISO();

  window.setMood = async function (btn) {
    document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const mood = btn.dataset.mood;
    const messages = {
      Joyful:    'That spark is contagious \u2728 Carry it with you today.',
      Motivated: "You've got this. Let's make it count \uD83D\uDD25",
      Calm:      'Peaceful energy is powerful energy \uD83C\uDF3F',
      Tender:    'Be gentle with yourself today \uD83C\uDF38',
      Dreamy:    'The best ideas live in that space \uD83C\uDF19',
      Blah:      "That's okay too. Small steps still count \uD83D\uDC9B"
    };
    const el = document.getElementById('moodSaved');
    if (el) el.textContent = messages[mood] || '';
    try { await api('PUT', `/api/mood/${today}`, { mood }); } catch (_) {}
  };

  // Restore today's mood
  api('GET', `/api/mood/${today}`).then(data => {
    if (data.mood) {
      const btn = document.querySelector(`.mood-btn[data-mood="${data.mood}"]`);
      if (btn) window.setMood(btn);
    }
  }).catch(() => {});
}

/* ============================================
   TO-DO LIST (todo.html)
   ============================================ */
function initTodo() {
  if (!document.getElementById('taskInput')) return;

  let tasks = [];
  let selectedPriority = 'mid';
  const todayStr = new Date().toDateString(); // for done_date matching

  window.selectPriority = function (p) {
    selectedPriority = p;
    ['high','mid','low'].forEach(x =>
      document.getElementById('p-'+x).classList.toggle('selected', x === p)
    );
  };

  window.addTask = async function () {
    const input = document.getElementById('taskInput');
    const text  = input.value.trim();
    if (!text) return;
    try {
      const task = await api('POST', '/api/tasks', { text, priority: selectedPriority });
      tasks.push(task);
      input.value = '';
      render();
    } catch (e) { showToast('Could not add task.'); }
  };

  window.toggleTask = async function (id) {
    const t = tasks.find(x => x.id === id);
    if (!t) return;
    const newDone     = !t.done;
    const newDoneDate = newDone ? todayISO() : null;
    try {
      const updated = await api('PATCH', `/api/tasks/${id}`, { done: newDone, done_date: newDoneDate });
      Object.assign(t, updated);
      render();
      if (newDone) {
        const todayDone = tasks.filter(x => x.done && x.done_date && new Date(x.done_date).toDateString() === todayStr).length;
        if (todayDone % 3 === 0) showToast('\uD83C\uDF89 You earned a heart! Keep going! \uD83D\uDC96');
      }
    } catch (e) { showToast('Could not update task.'); }
  };

  window.deleteTask = async function (id) {
    try {
      await api('DELETE', `/api/tasks/${id}`);
      tasks = tasks.filter(x => x.id !== id);
      render();
    } catch (e) { showToast('Could not delete task.'); }
  };

  function render() {
    const todayDone = tasks.filter(x => x.done && x.done_date && new Date(x.done_date).toDateString() === todayStr).length;
    const pending   = tasks.filter(x => !x.done).length;
    document.getElementById('doneCount').textContent    = todayDone;
    document.getElementById('pendingCount').textContent = pending;

    const heartsRow = document.getElementById('heartsRow');
    const earned    = Math.floor(todayDone / 3);
    const progress  = todayDone % 3;
    let h = '';
    for (let i = 0; i < earned;   i++) h += '<span class="heart earned">\uD83D\uDC96</span>';
    for (let i = 0; i < progress; i++) h += '<span class="heart">\uD83E\uDD0D</span>';
    heartsRow.innerHTML = h ||
      '<span style="font-size:0.8rem;color:var(--text-soft);">Complete 3 tasks to earn a heart \uD83E\uDD0D</span>';

    const order  = { high:0, mid:1, low:2 };
    const active = tasks.filter(x => !x.done).sort((a,b) => order[a.priority]-order[b.priority]);
    const done   = tasks.filter(x =>  x.done).sort((a,b) => order[a.priority]-order[b.priority]);
    const list   = document.getElementById('tasksList');
    const empty  = document.getElementById('emptyState');

    if (!tasks.length) { list.innerHTML = ''; empty.style.display = 'block'; return; }
    empty.style.display = 'none';
    let html = '';
    if (active.length) { html += '<div class="section-title">Pending</div>';        active.forEach(t => html += taskHTML(t)); }
    if (done.length)   { html += '<div class="section-title">Completed \u2713</div>'; done.forEach(t => html += taskHTML(t)); }
    list.innerHTML = html;
  }

  function taskHTML(t) {
    const pLabels = { high:'\uD83D\uDD25 High', mid:'\uD83C\uDF38 Mid', low:'\uD83C\uDF3F Low' };
    return `<div class="task-item ${t.done?'done':''}">
      <div class="task-check ${t.done?'checked':''}" onclick="toggleTask(${t.id})"></div>
      <span class="task-text">${esc(t.text)}</span>
      <span class="task-priority ${t.priority}">${pLabels[t.priority]}</span>
      <button class="task-delete" onclick="deleteTask(${t.id})">\u2715</button>
    </div>`;
  }

  document.getElementById('taskInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') window.addTask();
  });

  // Load tasks
  api('GET', '/api/tasks').then(data => {
    tasks = data;
    render();
  }).catch(() => showToast('Could not load tasks.'));
}

/* ============================================
   EXAM & ASSIGNMENT TRACKER (tracker.html)
   ============================================ */
function initTracker() {
  if (!document.getElementById('calGrid')) return;

  let events        = [];
  let selectedEPrio = 'mid';
  let currentMonth  = new Date().getMonth();
  let currentYear   = new Date().getFullYear();
  let selectedDate  = '';
  let activeFilter  = 'all';

  window.selectEPrio = function (p) {
    selectedEPrio = p;
    ['high','mid','low'].forEach(x =>
      document.getElementById('ep-'+x).classList.toggle('selected', x === p)
    );
  };

  window.setFilter = function (f) {
    activeFilter = f;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('f-'+f).classList.add('active');
    renderEvents();
  };

  window.changeMonth = function (d) {
    currentMonth += d;
    if (currentMonth > 11) { currentMonth = 0; currentYear++; }
    if (currentMonth < 0)  { currentMonth = 11; currentYear--; }
    renderCalendar();
  };

  window.selectCalDay = function (ds) {
    selectedDate = ds;
    document.getElementById('evDate').value = ds;
    renderCalendar();
  };

  window.addEvent = async function () {
    const title   = document.getElementById('evTitle').value.trim();
    const subject = document.getElementById('evSubject').value.trim();
    const type    = document.getElementById('evType').value;
    const date    = document.getElementById('evDate').value;
    if (!title || !date) return;
    try {
      const ev = await api('POST', '/api/events', { title, subject, type, date, priority: selectedEPrio });
      events.push(ev);
      document.getElementById('evTitle').value   = '';
      document.getElementById('evSubject').value = '';
      document.getElementById('evDate').value    = '';
      renderCalendar(); renderEvents();
    } catch (e) { showToast('Could not add event.'); }
  };

  window.toggleEvent = async function (id) {
    const ev = events.find(x => x.id === id);
    if (!ev) return;
    try {
      const updated = await api('PATCH', `/api/events/${id}`, { done: !ev.done });
      Object.assign(ev, updated);
      renderEvents(); renderCalendar();
    } catch (e) { showToast('Could not update event.'); }
  };

  window.deleteEvent = async function (id) {
    try {
      await api('DELETE', `/api/events/${id}`);
      events = events.filter(x => x.id !== id);
      renderCalendar(); renderEvents();
    } catch (e) { showToast('Could not delete event.'); }
  };

  function renderCalendar() {
    const months = ['January','February','March','April','May','June',
                    'July','August','September','October','November','December'];
    document.getElementById('calMonth').textContent = months[currentMonth] + ' ' + currentYear;
    const grid  = document.getElementById('calGrid');
    const today = new Date();
    const first = new Date(currentYear, currentMonth, 1).getDay();
    const days  = new Date(currentYear, currentMonth+1, 0).getDate();
    const evDates = {};
    events.forEach(ev => {
      const d = new Date(ev.date+'T12:00:00');
      if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
        const k = d.getDate();
        if (!evDates[k]) evDates[k] = [];
        evDates[k].push(ev.type);
      }
    });
    let html = '';
    ['Su','Mo','Tu','We','Th','Fr','Sa'].forEach(d => { html += `<div class="cal-day-name">${d}</div>`; });
    for (let i = 0; i < first; i++) html += `<div class="cal-day empty"></div>`;
    for (let d = 1; d <= days; d++) {
      const isToday    = d===today.getDate() && currentMonth===today.getMonth() && currentYear===today.getFullYear();
      const dateStr    = `${currentYear}-${String(currentMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const isSelected = dateStr === selectedDate;
      const types      = evDates[d] || [];
      const hasExam    = types.includes('exam');
      html += `<div class="cal-day ${isToday?'today':''} ${isSelected?'selected':''} ${hasExam?'has-event-exam':types.length?'has-event':''}" onclick="selectCalDay('${dateStr}')">${d}</div>`;
    }
    grid.innerHTML = html;
  }

  function renderEvents() {
    const container = document.getElementById('eventsList');
    let filtered = events.filter(ev => activeFilter==='all' || ev.type===activeFilter);
    filtered.sort((a,b) => new Date(a.date)-new Date(b.date));
    if (!filtered.length) {
      container.innerHTML = `<div class="empty-events"><div class="big">\uD83D\uDCC5</div><div>Nothing here yet \u2014 add your first event!</div></div>`;
      return;
    }
    const today    = new Date(); today.setHours(0,0,0,0);
    const upcoming = filtered.filter(e => !e.done && new Date(e.date+'T12:00:00') >= today);
    const past     = filtered.filter(e =>  e.done || new Date(e.date+'T12:00:00') < today);
    let html = '';
    if (upcoming.length) { html += `<div class="events-group-label">Upcoming</div>`;         upcoming.forEach(ev => html += eventHTML(ev)); }
    if (past.length)     { html += `<div class="events-group-label">Past / Completed</div>`; past.forEach(ev => html += eventHTML(ev)); }
    container.innerHTML = html;
  }

  function eventHTML(ev) {
    const today  = new Date(); today.setHours(0,0,0,0);
    const evDate = new Date(ev.date+'T12:00:00');
    const diff   = Math.round((evDate-today)/86400000);
    let chip = '';
    if (!ev.done) {
      if      (diff < 0)   chip = `<span class="days-chip urgent">Overdue</span>`;
      else if (diff === 0) chip = `<span class="days-chip urgent">Today!</span>`;
      else if (diff <= 3)  chip = `<span class="days-chip urgent">${diff}d left</span>`;
      else if (diff <= 7)  chip = `<span class="days-chip soon">${diff}d left</span>`;
      else                 chip = `<span class="days-chip ok">${diff}d left</span>`;
    }
    const typeL = { exam:'\uD83D\uDCDA Exam', assignment:'\uD83D\uDCDD Assignment', quiz:'\uD83D\uDCCB Quiz', project:'\uD83C\uDFA8 Project' };
    const prioL = { high:'\uD83D\uDD25 High', mid:'\uD83C\uDF38 Mid', low:'\uD83C\uDF3F Low' };
    const ds    = evDate.toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
    return `<div class="event-card ${ev.type}-type ${ev.done?'done-event':''}">
      <div class="event-info">
        <div class="event-title">${esc(ev.title)}</div>
        <div class="event-meta">
          <span class="event-tag ${ev.type}-type">${typeL[ev.type]}</span>
          ${ev.subject ? `<span class="event-subject">${esc(ev.subject)}</span>` : ''}
          <span class="event-date">\uD83D\uDCC5 ${ds}</span>
          <span class="event-prio ${ev.priority}">${prioL[ev.priority]}</span>
          ${chip}
        </div>
      </div>
      <div class="event-actions">
        <button class="ev-btn ev-done-btn" onclick="toggleEvent(${ev.id})">${ev.done?'\u21A9':'\u2713'}</button>
        <button class="ev-btn ev-del-btn"  onclick="deleteEvent(${ev.id})">\u2715</button>
      </div>
    </div>`;
  }

  api('GET', '/api/events').then(data => {
    events = data;
    renderCalendar();
    renderEvents();
  }).catch(() => showToast('Could not load events.'));
}

/* ============================================
   POMODORO (pomodoro.html)
   ============================================ */
function initPomodoro() {
  if (!document.getElementById('timerTime')) return;

  const quotes = [
    { text: 'The secret of getting ahead is getting started.', author: 'Mark Twain' },
    { text: "You don't have to be great to start, but you have to start to be great.", author: 'Zig Ziglar' },
    { text: 'Focus on being productive instead of busy.', author: 'Tim Ferriss' },
    { text: 'Done is better than perfect.', author: 'Sheryl Sandberg' },
    { text: "The key is not to prioritise what's on your schedule, but to schedule your priorities.", author: 'Stephen Covey' },
    { text: 'Small steps every day lead to big results.', author: 'Anonymous' },
    { text: "Believe you can and you're halfway there.", author: 'Theodore Roosevelt' },
    { text: 'Your future is created by what you do today, not tomorrow.', author: 'Robert T. Kiyosaki' },
    { text: 'An hour of planning can save you 10 hours of doing.', author: 'Dale Carnegie' },
    { text: "It always seems impossible until it's done.", author: 'Nelson Mandela' },
    { text: 'The most effective way to do it, is to do it.', author: 'Amelia Earhart' },
  ];
  const q = quotes[new Date().getDate() % quotes.length];
  document.getElementById('quoteText').textContent   = q.text;
  document.getElementById('quoteAuthor').textContent = '\u2014 ' + q.author;

  const today  = todayISO();
  let focusMin = 25, breakMin = 5, totalSec = 1500, remainSec = 1500;
  let timerInterval = null, running = false, isBreak = false;
  let stats = { sessions: 0, focus_min: 0, breaks: 0 };
  let puppyAngle = -90, animFrame = null;
  const R = 130, CX = 150, CY = 150, CIRCUMFERENCE = 2 * Math.PI * R;

  async function saveStats() {
    try { await api('PUT', `/api/pomo/${today}`, stats); } catch (_) {}
  }

  window.setMode = function (focus, brk) {
    if (running) return;
    focusMin = focus; breakMin = brk;
    totalSec = focus * 60; remainSec = totalSec;
    isBreak  = false;
    document.getElementById('mode-25').classList.toggle('active', focus===25);
    document.getElementById('mode-50').classList.toggle('active', focus===50);
    updateDisplay(); resetRing();
  };

  window.startTimer = function () {
    if (running) return;
    running = true;
    document.getElementById('startBtn').style.display = 'none';
    document.getElementById('pauseBtn').style.display = '';
    document.getElementById('stopBtn').style.display  = '';
    document.getElementById('guideCircle').classList.add('hidden');
    startPuppyAnim();
    timerInterval = setInterval(tick, 1000);
  };

  window.pauseTimer = function () {
    running = false; clearInterval(timerInterval); cancelAnimationFrame(animFrame);
    const btn = document.getElementById('pauseBtn');
    btn.textContent = '\u25B6 Resume'; btn.onclick = window.resumeTimer;
  };

  window.resumeTimer = function () {
    running = true;
    const btn = document.getElementById('pauseBtn');
    btn.textContent = '\u23F8 Pause'; btn.onclick = window.pauseTimer;
    startPuppyAnim(); timerInterval = setInterval(tick, 1000);
  };

  window.stopTimer = function () {
    running = false; clearInterval(timerInterval); cancelAnimationFrame(animFrame);
    isBreak = false; remainSec = totalSec;
    document.getElementById('startBtn').style.display = '';
    document.getElementById('pauseBtn').style.display = 'none';
    document.getElementById('pauseBtn').textContent   = '\u23F8 Pause';
    document.getElementById('pauseBtn').onclick       = window.pauseTimer;
    document.getElementById('stopBtn').style.display  = 'none';
    updateDisplay(); resetRing();
  };

  function tick() {
    if (remainSec <= 0) {
      clearInterval(timerInterval); cancelAnimationFrame(animFrame); running = false;
      if (!isBreak) {
        stats.sessions++; stats.focus_min += focusMin;
        saveStats(); updateStats();
        isBreak = true; remainSec = breakMin * 60; totalSec = breakMin * 60;
        puppyAngle = -90; document.getElementById('footstepsSvg').innerHTML = '';
        playBell();
        setTimeout(() => {
          if (!running) { running = true; startPuppyAnim(); timerInterval = setInterval(tick, 1000); }
        }, 800);
      } else {
        stats.breaks++; saveStats();
        isBreak = false; remainSec = focusMin * 60; totalSec = focusMin * 60;
        puppyAngle = -90; document.getElementById('footstepsSvg').innerHTML = '';
        playBell();
        document.getElementById('startBtn').style.display = '';
        document.getElementById('pauseBtn').style.display = 'none';
        document.getElementById('stopBtn').style.display  = 'none';
        document.getElementById('guideCircle').classList.remove('hidden');
        updateStats();
      }
      updateDisplay(); updateRing(); return;
    }
    remainSec--; updateDisplay(); updateRing();
  }

  function updateDisplay() {
    const m = Math.floor(remainSec/60), s = remainSec % 60;
    document.getElementById('timerTime').textContent  = String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
    document.getElementById('timerPhase').textContent = isBreak ? '\uD83C\uDF3F Break' : '\uD83C\uDFAF Focus';
  }

  function updateRing() {
    const progress = 1 - remainSec / totalSec;
    document.getElementById('progressRing').style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);
    const angle = -90 + progress * 360;
    if (Math.floor(progress * 360) % 18 === 0) drawFootstep(angle);
    puppyAngle = angle; positionPuppy(angle);
  }

  function resetRing() {
    document.getElementById('progressRing').style.strokeDashoffset = '0';
    puppyAngle = -90; positionPuppy(-90);
    document.getElementById('footstepsSvg').innerHTML = '';
    document.getElementById('guideCircle').classList.remove('hidden');
    updateStats();
  }

  function positionPuppy(angle) {
    const rad = angle * Math.PI / 180;
    const p   = document.getElementById('puppySvg');
    p.style.left      = (CX + R * Math.cos(rad) - 28) + 'px';
    p.style.top       = (CY + R * Math.sin(rad) - 28) + 'px';
    p.style.transform = `rotate(${angle + 90}deg)`;
  }

  function startPuppyAnim() {
    let t = 0;
    function step() {
      if (!running) return;
      t += 0.18;
      const s  = Math.sin(t) * 6;
      const fl = document.getElementById('legFL'), fr = document.getElementById('legFR');
      const bl = document.getElementById('legBL'), br = document.getElementById('legBR');
      if (fl) { fl.setAttribute('x2', 20+s); fr.setAttribute('x2', 28-s); bl.setAttribute('x2', 28+s); br.setAttribute('x2', 36-s); }
      animFrame = requestAnimationFrame(step);
    }
    step();
  }

  function drawFootstep(angle) {
    const svg = document.getElementById('footstepsSvg');
    const rad = angle * Math.PI / 180;
    const c   = document.createElementNS('http://www.w3.org/2000/svg','circle');
    c.setAttribute('cx', CX + R * Math.cos(rad));
    c.setAttribute('cy', CY + R * Math.sin(rad));
    c.setAttribute('r', 3);
    c.setAttribute('fill', isBreak ? 'rgba(106,106,154,0.5)' : 'rgba(212,175,55,0.45)');
    svg.appendChild(c);
  }

  function updateStats() {
    document.getElementById('statSessions').textContent = stats.sessions;
    document.getElementById('statFocus').textContent    = stats.focus_min;
    document.getElementById('statBreaks').textContent   = stats.breaks;
    const dots = document.getElementById('sessionsDots');
    let h = '';
    for (let i = 0; i < Math.max(stats.sessions, 4); i++)
      h += `<div class="session-dot ${i < stats.sessions ? 'done' : ''}"></div>`;
    dots.innerHTML = h;
    const l = stats.sessions;
    document.getElementById('sessionsLabel').textContent = l + (l===1 ? ' session' : ' sessions') + ' today';
  }

  function playBell() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = 880; osc.type = 'sine';
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.5);
      osc.start(); osc.stop(ctx.currentTime + 1.5);
    } catch (_) {}
  }

  positionPuppy(-90);
  updateDisplay();

  // Load today's stats from DB
  api('GET', `/api/pomo/${today}`).then(data => {
    stats = { sessions: data.sessions || 0, focus_min: data.focus_min || 0, breaks: data.breaks || 0 };
    updateStats();
  }).catch(() => updateStats());
}

/* ── BOOT ── */
document.addEventListener('DOMContentLoaded', function () {
  initMood();
  initTodo();
  initTracker();
  initPomodoro();
});