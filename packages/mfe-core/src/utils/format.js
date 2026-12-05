/**
 * Format a date/time value to YYYY/MM/DD hh:mm:ss in local time.
 * @param {string|number} val - ISO string or timestamp
 * @returns {string} Formatted local time string, or '-' if falsy
 */
export function formatTime(val) {
  if (!val) return '-'
  const d = new Date(val)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** Message formats that the broker uses to send data to applications and networks (core 0.5). */
export const DATA_FORMATS = ['json', 'protobuf']

/**
 * i18n key of a data format. A missing value means JSON.
 * @param {string|null|undefined} format
 * @returns {string}
 */
export function dataFormatKey(format) {
  return format === 'protobuf' ? 'core.common.formatProtobuf' : 'core.common.formatJson'
}

/**
 * Options for a format select.
 * @param {Function} t - i18n translate function
 * @returns {Array<{ label: string, value: string }>}
 */
export function dataFormatOptions(t) {
  return DATA_FORMATS.map((value) => ({ label: t(dataFormatKey(value)), value }))
}
