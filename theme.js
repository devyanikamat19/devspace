/* ============================================
   DEVSPACE — theme.js
   Handles Barbie ↔ Batman theme toggle,
   persists choice to localStorage,
   and applies on every page load.
   ============================================ */

(function () {
  const STORAGE_KEY = 'devspace_theme';
  const BATMAN = 'batman';

  /* Apply saved theme immediately (before paint) */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === BATMAN ? BATMAN : '');
    updateToggleUI(theme);
  }

  /* Update the toggle button text/label */
  function updateToggleUI(theme) {
    const btn = document.getElementById('themeToggleBtn');
    if (!btn) return;
    if (theme === BATMAN) {
      btn.textContent = '🌸 Barbie';
      btn.title = 'Switch to Barbie theme';
    } else {
      btn.textContent = '🦇 Batman';
      btn.title = 'Switch to Batman theme';
    }
  }

  /* Toggle between themes */
  function toggleTheme() {
    const current = localStorage.getItem(STORAGE_KEY) || 'barbie';
    const next = current === BATMAN ? 'barbie' : BATMAN;
    localStorage.setItem(STORAGE_KEY, next);
    applyTheme(next);
  }

  /* Initialise on DOM ready */
  function init() {
    const saved = localStorage.getItem(STORAGE_KEY) || 'barbie';
    applyTheme(saved);

    const btn = document.getElementById('themeToggleBtn');
    if (btn) btn.addEventListener('click', toggleTheme);
  }

  /* Run as early as possible to avoid flash */
  const saved = localStorage.getItem(STORAGE_KEY) || 'barbie';
  document.documentElement.setAttribute('data-theme', saved === BATMAN ? BATMAN : '');

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();