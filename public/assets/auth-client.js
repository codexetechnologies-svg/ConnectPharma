// Password-auth client for the static Connect Pharma app.
// The session lives in an HttpOnly cookie, so every credentialed fetch sends
// it automatically — no tokens are ever exposed to JavaScript. Exposes
// window.authFetch, window.getSessionUser, and window.signOut for the shared
// page chrome.
(function () {
  // fetch() wrapper that always sends cookies cross-origin-safe.
  window.authFetch = async function (url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (!headers['Content-Type'] && !(options.body instanceof FormData) && options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    return fetch(url, { credentials: 'include', ...options, headers });
  };

  // Returns { user } from /api/auth/me, or null when signed out.
  window.getSessionUser = async function () {
    const response = await window.authFetch('/api/auth/me');
    if (!response.ok) return null;
    const data = await response.json().catch(() => ({}));
    return data.user || null;
  };

  window.signOut = async function () {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } catch {
      // The cookie is cleared server-side; a network failure here is harmless
      // because the JWT expires on its own.
    }
    try {
      sessionStorage.removeItem('connect-pharma-role');
      sessionStorage.removeItem('cp_auth_role');
    } catch {
      // ignore storage failures
    }
    location.assign('/login.html');
  };
})();
