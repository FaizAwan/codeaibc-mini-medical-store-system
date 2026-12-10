/* ===========================================================
   Auth: login, logout, current user, role guard
   Session is stored in sessionStorage (cleared when tab closes).
   =========================================================== */
const Auth = (function () {
  const SESSION = 'pharmacy_session';

  async function login(username, password) {
    const user = DB.all('users').find(u => u.username === username);
    if (!user) return false;
    const hash = await DB.hashPassword(password, user.salt);
    if (hash !== user.passwordHash) return false;
    sessionStorage.setItem(SESSION, JSON.stringify({ id: user.id, name: user.name, role: user.role, username: user.username }));
    return true;
  }
  function current() {
    const raw = sessionStorage.getItem(SESSION);
    return raw ? JSON.parse(raw) : null;
  }
  function logout() {
    sessionStorage.removeItem(SESSION);
    location.href = 'index.html';
  }
  // Call at the top of every protected page.
  // roles: array of allowed roles, e.g. ['owner'] or ['owner','salesman']
  function guard(roles) {
    const user = current();
    if (!user) { location.href = 'index.html'; return null; }
    if (roles && !roles.includes(user.role)) {
      alert('You do not have access to this page.');
      location.href = 'dashboard.html';
      return null;
    }
    return user;
  }
  return { login, current, logout, guard };
})();