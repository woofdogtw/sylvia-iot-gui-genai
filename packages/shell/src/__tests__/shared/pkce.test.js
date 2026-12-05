import { describe, it, expect, afterEach, vi } from 'vitest'
import {
  base64UrlEncode,
  sha256,
  createCodeChallenge,
  createPkcePair,
  createState,
} from '@sylvia-iot/shared/utils/pkce.js'

// RFC 7636, Appendix B.
const RFC_VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
const RFC_CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'

/** Replace `crypto` with one that has `getRandomValues` but no `subtle` (insecure context). */
function stubInsecureCrypto() {
  const real = globalThis.crypto
  vi.stubGlobal('crypto', { getRandomValues: (arr) => real.getRandomValues(arr) })
}

describe('pkce', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('base64UrlEncode()', () => {
    it('should use the URL-safe alphabet without padding', () => {
      expect(base64UrlEncode(new Uint8Array([0xfb, 0xff, 0xfe]))).toBe('-__-')
      expect(base64UrlEncode(new Uint8Array([0x61]))).toBe('YQ')
      expect(base64UrlEncode(new Uint8Array([]))).toBe('')
    })
  })

  describe('createCodeChallenge()', () => {
    it('should match the RFC 7636 test vector with Web Crypto', async () => {
      expect(globalThis.crypto.subtle).toBeTruthy()
      expect(await createCodeChallenge(RFC_VERIFIER)).toBe(RFC_CHALLENGE)
    })

    it('should match the RFC 7636 test vector without Web Crypto', async () => {
      stubInsecureCrypto()
      expect(globalThis.crypto.subtle).toBeUndefined()
      expect(await createCodeChallenge(RFC_VERIFIER)).toBe(RFC_CHALLENGE)
    })
  })

  describe('sha256()', () => {
    it('should give the same digest on both paths', async () => {
      const data = new TextEncoder().encode('Sylvia-IoT')
      const subtle = await sha256(data)
      stubInsecureCrypto()
      const noble = await sha256(data)
      expect(noble).toEqual(subtle)
      expect(noble).toHaveLength(32)
    })
  })

  describe('createPkcePair()', () => {
    it('should create a 43-character base64url verifier and its challenge', async () => {
      const { verifier, challenge } = await createPkcePair()
      expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/)
      expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/)
      expect(challenge).toBe(await createCodeChallenge(verifier))
    })

    it('should work without Web Crypto', async () => {
      stubInsecureCrypto()
      const { verifier, challenge } = await createPkcePair()
      expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/)
      expect(challenge).toBe(await createCodeChallenge(verifier))
    })

    it('should create a different verifier every time', async () => {
      const a = await createPkcePair()
      const b = await createPkcePair()
      expect(a.verifier).not.toBe(b.verifier)
    })
  })

  describe('createState()', () => {
    it('should create 16 random bytes as hex', () => {
      const state = createState()
      expect(state).toMatch(/^[0-9a-f]{32}$/)
      expect(createState()).not.toBe(state)
    })
  })
})
