import { describe, it, expect, beforeEach, vi } from 'vitest'

const { Dialog, Notify } = vi.hoisted(() => ({
  Dialog: { create: vi.fn() },
  Notify: { create: vi.fn() },
}))
vi.mock('quasar', () => ({ Dialog, Notify }))

import { runDelete, showApiError } from '@sylvia-iot/mfe-core/src/utils/notify.js'

const t = (key) => key

describe('core notify helpers', () => {
  beforeEach(() => {
    Dialog.create.mockClear()
    Notify.create.mockClear()
  })

  describe('runDelete()', () => {
    it('should notify success and call onDone', async () => {
      const onDone = vi.fn()
      const gone = await runDelete(() => Promise.resolve(), t, onDone)

      expect(gone).toBe(true)
      expect(onDone).toHaveBeenCalledTimes(1)
      expect(Notify.create).toHaveBeenCalledWith(expect.objectContaining({
        type: 'positive', message: 'core.common.deleteSuccess',
      }))
      expect(Dialog.create).not.toHaveBeenCalled()
    })

    it('should treat 404 as already removed', async () => {
      const onDone = vi.fn()
      const gone = await runDelete(
        () => Promise.reject({ response: { status: 404, data: { code: 'err_not_found' } } }),
        t,
        onDone,
      )

      expect(gone).toBe(true)
      expect(onDone).toHaveBeenCalledTimes(1)
      expect(Notify.create).toHaveBeenCalledWith(expect.objectContaining({
        type: 'info', message: 'core.common.alreadyDeleted',
      }))
      expect(Dialog.create).not.toHaveBeenCalled()
    })

    it('should show other errors and keep the dialog open', async () => {
      const onDone = vi.fn()
      const gone = await runDelete(
        () => Promise.reject({ response: { status: 400, data: { code: 'err_broker_not_unit_owner', message: 'no' } } }),
        t,
        onDone,
      )

      expect(gone).toBe(false)
      expect(onDone).not.toHaveBeenCalled()
      expect(Dialog.create).toHaveBeenCalledWith({
        title: 'err_broker_not_unit_owner',
        message: 'no',
      })
    })
  })

  describe('showApiError()', () => {
    it('should use the localized label of the error code', () => {
      const tr = (key) => (key === 'apiError.err_broker_invite_invalid' ? 'Invalid code' : key)
      showApiError({ response: { status: 400, data: { code: 'err_broker_invite_invalid', message: 'm' } } }, tr)
      expect(Dialog.create).toHaveBeenCalledWith({ title: 'Invalid code', message: 'm' })
    })
  })
})

describe('shared error labels for core 0.5', () => {
  it('should include the new broker error codes in both locales', async () => {
    const { default: shared } = await import('@sylvia-iot/shared/i18n')
    for (const locale of ['en-US', 'zh-TW']) {
      expect(shared[locale].apiError.err_broker_not_unit_owner).toBeTruthy()
      expect(shared[locale].apiError.err_broker_invite_invalid).toBeTruthy()
    }
  })
})
