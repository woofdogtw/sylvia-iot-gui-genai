/** sessionStorage key of the route a logged-out user asked for. */
export const LOGIN_REDIRECT_KEY = 'login_redirect'

const CALLBACK_PATH = '/auth/callback'

/**
 * Whether a path is an internal route path that is safe to return to after login.
 *
 * @param {unknown} path
 * @returns {boolean}
 */
export function isSafeRedirect(path) {
  return (
    typeof path === 'string' &&
    path.startsWith('/') &&
    !path.startsWith('//') &&
    !path.startsWith('/\\') &&
    path !== CALLBACK_PATH &&
    !path.startsWith(`${CALLBACK_PATH}?`) &&
    !path.startsWith(`${CALLBACK_PATH}#`)
  )
}

/**
 * Remember the route a logged-out user asked for (for example, a unit join link).
 *
 * @param {string} fullPath - `to.fullPath` of the route, including its query and hash.
 */
export function saveLoginRedirect(fullPath) {
  if (isSafeRedirect(fullPath)) {
    sessionStorage.setItem(LOGIN_REDIRECT_KEY, fullPath)
  }
}

/**
 * Read and remove the remembered route.
 *
 * @returns {string | null} The path to return to, or `null` to go to the home page.
 */
export function takeLoginRedirect() {
  const path = sessionStorage.getItem(LOGIN_REDIRECT_KEY)
  sessionStorage.removeItem(LOGIN_REDIRECT_KEY)
  return isSafeRedirect(path) ? path : null
}
