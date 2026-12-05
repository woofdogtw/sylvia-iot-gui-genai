/**
 * OAuth2 PKCE (RFC 7636, S256) helpers.
 *
 * `crypto.getRandomValues` is available in every context, but `crypto.subtle` only exists in
 * secure contexts (HTTPS or localhost). On plain HTTP (for example, a router opened at
 * `http://<LAN IP>`), SHA-256 falls back to `@noble/hashes`, which is loaded on demand so that
 * secure-context users do not download it.
 */

/**
 * Encode bytes as base64url without padding.
 *
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function base64UrlEncode(bytes) {
  let binary = ''
  for (const b of bytes) {
    binary += String.fromCharCode(b)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/**
 * Compute SHA-256 of the given bytes.
 *
 * @param {Uint8Array} data
 * @returns {Promise<Uint8Array>}
 */
export async function sha256(data) {
  const subtle = globalThis.crypto?.subtle
  if (subtle) {
    return new Uint8Array(await subtle.digest('SHA-256', data))
  }
  const { sha256: nobleSha256 } = await import('@noble/hashes/sha2.js')
  return nobleSha256(data)
}

/**
 * Compute the S256 code challenge of a code verifier.
 *
 * @param {string} verifier
 * @returns {Promise<string>}
 */
export async function createCodeChallenge(verifier) {
  return base64UrlEncode(await sha256(new TextEncoder().encode(verifier)))
}

/**
 * Create a PKCE pair: a 43-character verifier (32 random bytes, base64url) and its S256 challenge.
 *
 * @returns {Promise<{ verifier: string, challenge: string }>}
 */
export async function createPkcePair() {
  const verifier = base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)))
  const challenge = await createCodeChallenge(verifier)
  return { verifier, challenge }
}

/**
 * Create a random OAuth2 `state` value (16 random bytes, hex).
 *
 * @returns {string}
 */
export function createState() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
