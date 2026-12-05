import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'
import { login, navigateTo, waitForTableLoad } from './helpers.js'

/*
 * CSV export strategies (see `@sylvia-iot/shared/utils/csv.js`):
 * - picker: File System Access API (Chromium). Playwright cannot drive the native picker, so the
 *   test replaces it with an in-memory file handle.
 * - worker: Service Worker streaming through the download manager (Firefox, Safari).
 * - blob: insecure contexts (http://<LAN IP>).
 */

const EXPORT_BUTTON = 'button[title="Export CSV"], button[title="匯出 CSV"]'

async function openUserPage(page) {
  await login(page)
  await navigateTo(page, '/core/user')
  await waitForTableLoad(page)
}

async function expectUserCsv(text) {
  const lines = text.trim().split(/\r?\n/)
  expect(lines.length).toBeGreaterThan(1)
  expect(lines[0]).toContain('account')
  expect(text).toContain('admin')
}

test.describe('CSV export', () => {
  test('should stream to the file chosen in the save-file picker', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'The File System Access API is Chromium only')

    await page.addInitScript(() => {
      window.__csv = { chunks: [], closed: false, aborted: false, suggestedName: null }
      window.showSaveFilePicker = async (options) => {
        window.__csv.suggestedName = options?.suggestedName
        return {
          createWritable: async () => ({
            write: async (chunk) => { window.__csv.chunks.push(Array.from(chunk)) },
            close: async () => { window.__csv.closed = true },
            abort: async () => { window.__csv.aborted = true },
          }),
        }
      }
    })
    await openUserPage(page)

    await page.click(EXPORT_BUTTON)
    await page.waitForFunction(() => window.__csv.closed || window.__csv.aborted, null, { timeout: 15000 })
    const result = await page.evaluate(() => ({
      ...window.__csv,
      text: new TextDecoder().decode(new Uint8Array(window.__csv.chunks.flat())),
    }))
    expect(result.aborted).toBe(false)
    expect(result.suggestedName).toBe('users.csv')
    await expectUserCsv(result.text)
  })

  test('should download through the Service Worker', async ({ page, browserName }) => {
    // Without the picker (as in Firefox and Safari), the Service Worker strategy is used.
    if (browserName === 'chromium') {
      await page.addInitScript(() => { window.showSaveFilePicker = undefined })
    }
    await openUserPage(page)

    const downloadPromise = page.waitForEvent('download', { timeout: 20000 })
    await page.click(EXPORT_BUTTON)
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe('users.csv')
    await expectUserCsv(await readFile(await download.path(), 'utf8'))

    const workers = await page.evaluate(async () =>
      (await navigator.serviceWorker.getRegistrations()).map((r) => r.active?.scriptURL || ''),
    )
    expect(workers.some((url) => url.endsWith('/csv-download-sw.js'))).toBe(true)
  })

  test('should fall back to a Blob download in an insecure context', async ({ page }) => {
    await page.addInitScript(() => {
      window.showSaveFilePicker = undefined
      Object.defineProperty(window, 'isSecureContext', { value: false })
    })
    await openUserPage(page)

    const downloadPromise = page.waitForEvent('download', { timeout: 20000 })
    await page.click(EXPORT_BUTTON)
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe('users.csv')
    await expectUserCsv(await readFile(await download.path(), 'utf8'))
  })
})
