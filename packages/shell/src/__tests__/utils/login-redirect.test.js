import { describe, it, expect, beforeEach } from 'vitest'
import {
  LOGIN_REDIRECT_KEY,
  isSafeRedirect,
  saveLoginRedirect,
  takeLoginRedirect,
} from 'src/utils/login-redirect.js'

describe('login-redirect', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  describe('isSafeRedirect()', () => {
    it('should accept internal paths', () => {
      expect(isSafeRedirect('/home')).toBe(true)
      expect(isSafeRedirect('/core/unit-join#code=abc')).toBe(true)
      expect(isSafeRedirect('/core/device?unit=1')).toBe(true)
    })

    it('should reject other values', () => {
      expect(isSafeRedirect(null)).toBe(false)
      expect(isSafeRedirect('')).toBe(false)
      expect(isSafeRedirect('home')).toBe(false)
      expect(isSafeRedirect('https://example.com/')).toBe(false)
      expect(isSafeRedirect('//example.com/')).toBe(false)
      expect(isSafeRedirect('/\\example.com/')).toBe(false)
      expect(isSafeRedirect('/auth/callback')).toBe(false)
      expect(isSafeRedirect('/auth/callback?code=1')).toBe(false)
    })
  })

  it('should save and take the path once', () => {
    saveLoginRedirect('/core/unit-join#code=abc')
    expect(sessionStorage.getItem(LOGIN_REDIRECT_KEY)).toBe('/core/unit-join#code=abc')
    expect(takeLoginRedirect()).toBe('/core/unit-join#code=abc')
    expect(takeLoginRedirect()).toBeNull()
  })

  it('should not save unsafe paths', () => {
    saveLoginRedirect('//example.com/')
    expect(sessionStorage.getItem(LOGIN_REDIRECT_KEY)).toBeNull()
  })

  it('should ignore a tampered stored value', () => {
    sessionStorage.setItem(LOGIN_REDIRECT_KEY, 'https://example.com/')
    expect(takeLoginRedirect()).toBeNull()
    expect(sessionStorage.getItem(LOGIN_REDIRECT_KEY)).toBeNull()
  })
})
