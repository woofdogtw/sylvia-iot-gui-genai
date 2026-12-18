import { Dialog } from 'quasar'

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
 * @param {string} [detail] - Optional localized explanation appended to the message.
 */
export function showApiError(error, t, detail) {
  const { title, message } = describeApiError(error, t)
  if (!detail) {
    Dialog.create({ title, message })
    return
  }
  // The explanation goes on its own paragraph; pre-line keeps the line breaks.
  Dialog.create({ title, message: `${message}\n\n${detail}`, style: 'white-space: pre-line' })
}
