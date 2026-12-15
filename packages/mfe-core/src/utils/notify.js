import { Dialog, Notify } from 'quasar'

/**
 * Describe an API error: a localized title from the error code and the raw message.
 * @param {object} error - Axios error object
 * @param {Function} t - i18n translate function
 * @returns {{ title: string, message: string }}
 */
export function describeApiError(error, t) {
  const code = error?.response?.data?.code
  const status = error?.response?.status

  let title
  if (code) {
    const key = `apiError.${code}`
    const translated = t(key)
    title = translated !== key ? translated : code
  } else {
    title = t('apiError.err_unknown')
  }

  let message
  if (error?.response?.data?.message) {
    message = error.response.data.message
  } else if (status) {
    message = `HTTP ${status}: ${error.response?.statusText || ''}`
  } else {
    message = error?.message || 'Unknown error'
  }

  return { title, message }
}

/**
 * Show an API error in a modal dialog with localized title and raw message body.
 * @param {object} error - Axios error object
 * @param {Function} t - i18n translate function
 */
export function showApiError(error, t) {
  const { title, message } = describeApiError(error, t)
  Dialog.create({
    title,
    message,
  })
}

/**
 * Show a success notification.
 * @param {string} message - Message to display
 */
export function notifySuccess(message) {
  Notify.create({
    type: 'positive',
    message,
    position: 'top',
    timeout: 3000,
  })
}

/**
 * Show an informational notification.
 * @param {string} message - Message to display
 */
export function notifyInfo(message) {
  Notify.create({
    type: 'info',
    message,
    position: 'top',
    timeout: 3000,
  })
}

/**
 * Show a warning notification. It stays longer than the others because it reports a problem.
 * @param {string} message - Message to display
 */
export function notifyWarning(message) {
  Notify.create({
    type: 'warning',
    message,
    position: 'top',
    timeout: 8000,
  })
}

/**
 * Call a DELETE API. Core 0.5 responds 404 when the resource no longer exists, which is treated
 * as "already removed": an informational notification instead of the error dialog.
 *
 * @param {() => Promise<unknown>} apiCall - The DELETE request.
 * @param {Function} t - i18n translate function
 * @param {() => void} onDone - Called after success or 404 (for example, close the dialog and refresh).
 * @returns {Promise<boolean>} Whether the resource is gone.
 */
export async function runDelete(apiCall, t, onDone) {
  try {
    await apiCall()
    notifySuccess(t('core.common.deleteSuccess'))
  } catch (err) {
    if (err?.response?.status !== 404) {
      showApiError(err, t)
      return false
    }
    notifyInfo(t('core.common.alreadyDeleted'))
  }
  onDone()
  return true
}
