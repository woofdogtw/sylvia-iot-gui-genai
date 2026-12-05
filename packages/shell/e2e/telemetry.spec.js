import { test, expect } from '@playwright/test'
import { login, navigateTo } from './helpers.js'

/*
 * Core 0.5: runtime telemetry settings (admin only). The settings belong to the running process,
 * so the test restores the original value at the end.
 */

test.describe('Telemetry Page', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
  })

  test('should show the Telemetry menu item to admin', async ({ page }) => {
    // The drawer is always visible at the default 1280px viewport (show-if-above).
    await page.locator('.q-drawer .q-item').first().waitFor({ timeout: 5000 })
    const coreCategory = page.locator('.q-expansion-item').filter({
      has: page.locator('.q-item__label', { hasText: /^Core$|^核心管理$/ }),
    })
    await coreCategory.click()
    await page.waitForTimeout(300)
    // The item text is the icon name followed by the label.
    await coreCategory.locator('.q-item', { hasText: /Telemetry$|遙測$/ }).click()
    await expect(page).toHaveURL(/#\/core\/telemetry$/)
  })

  test('should load, validate, save and restore the settings', async ({ page }) => {
    await navigateTo(page, '/core/telemetry')

    await expect(page.getByTestId('telemetry-scope')).toBeVisible()
    const logFilter = page.getByTestId('telemetry-log-filter')
    const apiRatio = page.getByTestId('telemetry-api-ratio')
    const save = page.getByTestId('telemetry-save')
    await expect(logFilter).not.toHaveValue('')
    await expect(save).toBeDisabled()

    const original = await apiRatio.inputValue()
    const changed = Number(original) === 0.5 ? '0.25' : '0.5'

    // Out of range: cannot save
    await apiRatio.fill('2')
    await expect(save).toBeDisabled()

    await apiRatio.fill(changed)
    await expect(save).toBeEnabled()
    await save.click()
    await expect(page.locator('.q-notification').last()).toContainText(/Telemetry settings updated|已更新遙測設定/)

    // The new value comes back from the server.
    await page.reload()
    await page.waitForTimeout(1500)
    await expect(apiRatio).toHaveValue(new RegExp(`^${changed}$`))
    await expect(save).toBeDisabled()

    // Restore
    await apiRatio.fill(original)
    await save.click()
    await page.waitForTimeout(1000)
    await page.reload()
    await page.waitForTimeout(1500)
    await expect(apiRatio).toHaveValue(original)
  })
})
