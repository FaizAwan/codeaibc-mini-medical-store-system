/* ===========================================================
   Theme: light / dark mode.
   Loaded in <head> so the saved theme applies before first paint
   (no flash of the wrong colors).
   =========================================================== */
const Theme = (function () {
  const KEY = 'pharmacare_theme';

  function saved() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function preferred() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function current() {
    return document.documentElement.getAttribute('data-theme') || 'light';
  }
  function apply(name) {
    document.documentElement.setAttribute('data-theme', name);
    document.querySelectorAll('.theme-switch').forEach(btn => {
      btn.innerHTML = name === 'dark' ? ICON_SUN : ICON_MOON;
      btn.setAttribute('aria-label', name === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      btn.title = name === 'dark' ? 'Light mode' : 'Dark mode';
    });
  }
  function set(name) {
    try { localStorage.setItem(KEY, name); } catch (e) { /* ignore */ }
    apply(name);
    window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: name } }));
  }
  function toggle() { set(current() === 'dark' ? 'light' : 'dark'); }

  const ICON_SUN = '<svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const ICON_MOON = '<svg class="icon" viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

  // Apply immediately (script runs in <head>)
  apply(saved() || preferred());

  // Wire any toggle buttons once the DOM is ready and on dynamic layouts
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('.theme-switch')) toggle();
  });

  return { current, set, toggle, apply, ICON_SUN, ICON_MOON };
})();