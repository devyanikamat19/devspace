/* ============================================
   DEVSPACE — auth.js
   All auth calls go to the Express API.
   Session is an httpOnly JWT cookie managed
   by the server — the frontend never touches it.
   ============================================ */
(function () {

  /* ── API helper ── */
  async function api(method, path, body) {
    const opts = {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    };
    if (body !== undefined) opts.body = JSON.stringify(body);
    const res  = await fetch(path, opts);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  }

  /* ── Session state ── */
  let _currentUser = null;
  window.dsGetUser = function () { return _currentUser; };

  /* ── Guard ── */
  window.requireAuth = async function () {
    try {
      const data   = await api('GET', '/api/auth/me');
      _currentUser = data.user;
      return true;
    } catch {
      window.location.href = 'auth.html';
      return false;
    }
  };

  /* ── Public API wrappers ── */
  window.dsRegister = (name, email, password) =>
    api('POST', '/api/auth/register', { name, email, password });

  window.dsLogin = (email, password) =>
    api('POST', '/api/auth/login', { email, password });

  window.dsLogout = async function () {
    try { await api('POST', '/api/auth/logout'); } catch (_) {}
    window.location.href = 'auth.html';
  };

  /* ── Generic authenticated fetch ── */
  window.apiFetch = async function (method, path, body) {
    const res = await api(method, path, body);
    return res;
  };

  /* ── Nav user chip ── */
  function renderNavUser(user) {
    const navRight = document.querySelector('.nav-right');
    if (!navRight || !user) return;
    if (document.querySelector('.nav-user-chip')) return;
    const chip = document.createElement('div');
    chip.className = 'nav-user-chip';
    chip.innerHTML =
      '<span class="nav-user-avatar">' + user.name.charAt(0).toUpperCase() + '</span>' +
      '<span class="nav-user-name">'   + user.name.replace(/&/g,'&amp;').replace(/</g,'&lt;') + '</span>' +
      '<button class="nav-logout-btn" onclick="dsLogout()">Sign out</button>';
    const toggle = navRight.querySelector('.theme-toggle-btn');
    if (toggle) navRight.insertBefore(chip, toggle);
    else navRight.appendChild(chip);
  }

  /* ── Auth page ── */
  function initAuthPage() {
    api('GET', '/api/auth/me').then(() => {
      window.location.href = 'index.html';
    }).catch(() => {});

    window.showTab = function (tab) {
      document.getElementById('form-login').classList.toggle('ds-hidden', tab !== 'login');
      document.getElementById('form-signup').classList.toggle('ds-hidden', tab !== 'signup');
      document.getElementById('tab-login').classList.toggle('active', tab === 'login');
      document.getElementById('tab-signup').classList.toggle('active', tab === 'signup');
      document.getElementById('auth-error').textContent = '';
    };

    window.handleLogin = async function () {
      const btn = document.getElementById('login-btn');
      const err = document.getElementById('auth-error');
      err.textContent = ''; btn.disabled = true; btn.textContent = 'Signing in\u2026';
      try {
        await window.dsLogin(
          document.getElementById('login-email').value,
          document.getElementById('login-password').value
        );
        window.location.href = 'index.html';
      } catch (e) {
        err.textContent = e.message; btn.disabled = false; btn.textContent = 'Sign in \u2192';
      }
    };

    window.handleSignup = async function () {
      const btn = document.getElementById('signup-btn');
      const err = document.getElementById('auth-error');
      err.textContent = ''; btn.disabled = true; btn.textContent = 'Creating account\u2026';
      try {
        await window.dsRegister(
          document.getElementById('signup-name').value,
          document.getElementById('signup-email').value,
          document.getElementById('signup-password').value
        );
        window.location.href = 'index.html';
      } catch (e) {
        err.textContent = e.message; btn.disabled = false; btn.textContent = 'Create account \u2192';
      }
    };

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      if (!document.getElementById('form-login').classList.contains('ds-hidden'))  window.handleLogin();
      if (!document.getElementById('form-signup').classList.contains('ds-hidden')) window.handleSignup();
    });
  }

  /* ── Boot ── */
  async function init() {
    if (document.getElementById('form-login')) {
      initAuthPage();
    } else {
      const ok = await window.requireAuth();
      if (ok) renderNavUser(_currentUser);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();