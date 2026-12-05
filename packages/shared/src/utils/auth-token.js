/**
 * Access token for requests that do not go through the shared axios instance (for example, CSV
 * downloads with `fetch` or a Service Worker). The shell registers a provider that refreshes an
 * expired token; without one, the stored token is used.
 */

let provider = null

/**
 * Register the access token provider (called by the shell).
 * @param {((options: { forceRefresh: boolean }) => Promise<string>) | null} fn
 */
export function setAccessTokenProvider(fn) {
  provider = fn
}

/**
 * Get a usable access token.
 * @param {{ forceRefresh?: boolean }} [options] - `forceRefresh` after a 401 response.
 * @returns {Promise<string>}
 */
export async function getAccessToken({ forceRefresh = false } = {}) {
  if (provider) {
    return (await provider({ forceRefresh })) || ''
  }
  return localStorage.getItem('access_token') || ''
}
