import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore, PKCE_STORAGE_KEY } from 'stores/auth-store.js'
import { createCodeChallenge } from '@sylvia-iot/shared/utils/pkce.js'
import axios from 'axios'

vi.mock('axios')

describe('authStore', () => {
  let store

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useAuthStore()
    localStorage.clear()
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  describe('initial state', () => {
    it('should start unauthenticated', () => {
      expect(store.isAuthenticated).toBe(false)
      expect(store.accessToken).toBe('')
      expect(store.refreshToken).toBe('')
      expect(store.user).toBeNull()
    })

    it('should restore tokens from localStorage', () => {
      localStorage.setItem('access_token', 'saved-token')
      localStorage.setItem('refresh_token', 'saved-refresh')
      localStorage.setItem('token_expires_at', '9999999999999')

      setActivePinia(createPinia())
      const restored = useAuthStore()

      expect(restored.accessToken).toBe('saved-token')
      expect(restored.refreshToken).toBe('saved-refresh')
      expect(restored.isAuthenticated).toBe(true)
    })
  })

  describe('login()', () => {
    let originalLocation
    let redirectedTo

    beforeEach(() => {
      redirectedTo = ''
      originalLocation = window.location
      delete window.location
      window.location = { set href(val) { redirectedTo = val }, get href() { return '' } }
    })

    afterEach(() => {
      window.location = originalLocation
    })

    it('should store state and verifier and redirect with a PKCE S256 challenge', async () => {
      await store.login()

      const saved = JSON.parse(sessionStorage.getItem(PKCE_STORAGE_KEY))
      expect(saved.state).toMatch(/^[0-9a-f]{32}$/)
      expect(saved.verifier).toMatch(/^[A-Za-z0-9_-]{43}$/)
      expect(sessionStorage.getItem('oauth_state')).toBeNull()

      const url = new URL(redirectedTo)
      expect(`${url.origin}${url.pathname}`).toBe('http://localhost:1080/auth/oauth2/auth')
      expect(url.searchParams.get('response_type')).toBe('code')
      expect(url.searchParams.get('client_id')).toBe('public')
      expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:9000/#/auth/callback')
      expect(url.searchParams.get('state')).toBe(saved.state)
      expect(url.searchParams.get('code_challenge_method')).toBe('S256')
      expect(url.searchParams.get('code_challenge')).toBe(await createCodeChallenge(saved.verifier))
      expect(url.searchParams.has('scope')).toBe(false)
    })

    it('should generate a new state and verifier for every login', async () => {
      await store.login()
      const first = JSON.parse(sessionStorage.getItem(PKCE_STORAGE_KEY))
      await store.login()
      const second = JSON.parse(sessionStorage.getItem(PKCE_STORAGE_KEY))
      expect(second.state).not.toBe(first.state)
      expect(second.verifier).not.toBe(first.verifier)
    })
  })

  describe('handleCallback()', () => {
    function savePending(state = 'test-state', verifier = 'test-verifier') {
      sessionStorage.setItem(PKCE_STORAGE_KEY, JSON.stringify({ state, verifier }))
    }

    it('should exchange code for tokens with the stored verifier', async () => {
      savePending()

      axios.post.mockResolvedValueOnce({
        data: {
          access_token: 'new-access',
          refresh_token: 'new-refresh',
          expires_in: 3600,
        },
      })
      axios.get.mockResolvedValueOnce({
        data: { data: { account: 'admin' } },
      })

      await store.handleCallback('auth-code', 'test-state')

      const [url, body] = axios.post.mock.calls[0]
      expect(url).toBe('http://localhost:1080/auth/oauth2/token')
      expect(body.get('grant_type')).toBe('authorization_code')
      expect(body.get('code')).toBe('auth-code')
      expect(body.get('redirect_uri')).toBe('http://localhost:9000/#/auth/callback')
      expect(body.get('client_id')).toBe('public')
      expect(body.get('code_verifier')).toBe('test-verifier')

      expect(store.accessToken).toBe('new-access')
      expect(store.refreshToken).toBe('new-refresh')
      expect(store.isAuthenticated).toBe(true)
      expect(store.user).toEqual({ account: 'admin' })
      expect(localStorage.getItem('access_token')).toBe('new-access')
      expect(sessionStorage.getItem(PKCE_STORAGE_KEY)).toBeNull()
    })

    it('should reject a wrong state without calling the token API', async () => {
      savePending('valid-state')

      await expect(
        store.handleCallback('auth-code', 'wrong-state'),
      ).rejects.toThrow('Invalid OAuth state')
      expect(axios.post).not.toHaveBeenCalled()
      expect(sessionStorage.getItem(PKCE_STORAGE_KEY)).toBeNull()
    })

    it('should reject a missing state', async () => {
      savePending('valid-state')

      await expect(store.handleCallback('auth-code', null)).rejects.toThrow('Invalid OAuth state')
      expect(axios.post).not.toHaveBeenCalled()
    })

    it('should reject when no login is pending', async () => {
      await expect(store.handleCallback('auth-code', 'any')).rejects.toThrow('Invalid OAuth state')
      expect(axios.post).not.toHaveBeenCalled()
    })

    it('should reject a corrupted pending entry', async () => {
      sessionStorage.setItem(PKCE_STORAGE_KEY, '{not json')

      await expect(store.handleCallback('auth-code', 'any')).rejects.toThrow('Invalid OAuth state')
      expect(sessionStorage.getItem(PKCE_STORAGE_KEY)).toBeNull()
    })

    it('should remove the pending entry when the token exchange fails', async () => {
      savePending()
      axios.post.mockRejectedValueOnce({ response: { status: 400, data: { error: 'invalid_request' } } })

      await expect(store.handleCallback('auth-code', 'test-state')).rejects.toBeTruthy()
      expect(sessionStorage.getItem(PKCE_STORAGE_KEY)).toBeNull()
      expect(store.isAuthenticated).toBe(false)
    })
  })

  describe('refreshAccessToken()', () => {
    it('should refresh tokens successfully', async () => {
      store.refreshToken = 'existing-refresh'

      axios.post.mockResolvedValueOnce({
        data: {
          access_token: 'refreshed-access',
          refresh_token: 'refreshed-refresh',
          expires_in: 3600,
        },
      })

      const result = await store.refreshAccessToken()

      expect(result).toBe(true)
      expect(store.accessToken).toBe('refreshed-access')
    })

    it('should return false when no refresh token exists', async () => {
      const result = await store.refreshAccessToken()
      expect(result).toBe(false)
    })

    it('should clear tokens on refresh failure', async () => {
      store.refreshToken = 'bad-refresh'
      store.accessToken = 'old-access'

      axios.post.mockRejectedValueOnce(new Error('Refresh failed'))

      const result = await store.refreshAccessToken()

      expect(result).toBe(false)
      expect(store.accessToken).toBe('')
      expect(store.refreshToken).toBe('')
    })
  })

  describe('logout()', () => {
    it('should clear all tokens', async () => {
      store.accessToken = 'token'
      store.refreshToken = 'refresh'
      store.user = { account: 'admin' }
      localStorage.setItem('access_token', 'token')

      axios.post.mockResolvedValueOnce({})

      await store.logout()

      expect(store.accessToken).toBe('')
      expect(store.refreshToken).toBe('')
      expect(store.user).toBeNull()
      expect(store.isAuthenticated).toBe(false)
      expect(localStorage.getItem('access_token')).toBeNull()
    })

    it('should clear tokens even if logout API fails', async () => {
      store.accessToken = 'token'
      axios.post.mockRejectedValueOnce(new Error('Network error'))

      await store.logout()

      expect(store.accessToken).toBe('')
      expect(store.isAuthenticated).toBe(false)
    })
  })

  describe('fetchTokenInfo()', () => {
    it('should set user on success', async () => {
      store.accessToken = 'valid-token'

      axios.get.mockResolvedValueOnce({
        data: { data: { account: 'admin', name: 'Admin User' } },
      })

      await store.fetchTokenInfo()

      expect(store.user).toEqual({ account: 'admin', name: 'Admin User' })
    })

    it('should set user to null on failure', async () => {
      store.accessToken = 'bad-token'
      store.user = { account: 'old' }

      axios.get.mockRejectedValueOnce(new Error('Unauthorized'))

      await store.fetchTokenInfo()

      expect(store.user).toBeNull()
    })
  })
})
