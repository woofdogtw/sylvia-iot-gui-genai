import { test, expect } from '@playwright/test'
import { login, coremgrApi, findUserId, navigateTo, waitForTableLoad } from './helpers.js'

/**
 * Helper: click the user button (person icon) in the toolbar to open the dropdown menu.
 */
async function openUserMenu(page) {
  const userBtn = page.locator('.q-toolbar .q-btn .q-icon:has-text("person")')
  await userBtn.waitFor({ timeout: 10000 })
  await userBtn.click()
  await page.waitForTimeout(300)
}

/**
 * Helper: open the profile dialog via user menu.
 */
async function openProfileDialog(page) {
  await openUserMenu(page)
  await page.locator('.q-menu .q-item').filter({ hasText: /Profile|個人資料/ }).click()
  await page.waitForTimeout(500)
}

test.describe('User Profile Dialog', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
  })

  test('should open profile dialog from user dropdown', async ({ page }) => {
    await openProfileDialog(page)

    // Verify dialog is open with profile title
    await expect(page.locator('.q-dialog .text-h6')).toContainText(/Profile|個人資料/)

    // Account should be displayed as read-only text (not an input)
    await expect(page.locator('.q-dialog .q-card')).toContainText('admin')
  })

  test('should show name field pre-filled', async ({ page }) => {
    await openProfileDialog(page)

    const nameField = page.locator('.q-dialog .q-field').filter({ hasText: /Name|名稱/ }).locator('input')
    await expect(nameField).toBeVisible()
  })

  test('should update name and reflect in header', async ({ page }) => {
    await openProfileDialog(page)

    // Update name
    const nameField = page.locator('.q-dialog .q-field').filter({ hasText: /Name|名稱/ }).locator('input')
    await nameField.clear()
    await nameField.fill('E2E Admin')

    // Click OK
    await page.locator('.q-dialog .q-card .q-card__actions .q-btn').filter({ hasText: /^OK$/i }).click()
    await page.waitForTimeout(2000)

    // Verify header updated
    await expect(page.locator('.q-toolbar .q-btn').filter({ hasText: /E2E Admin/i })).toBeVisible()

    // Restore original name
    await page.locator('.q-toolbar .q-btn').filter({ hasText: /E2E Admin/i }).click()
    await page.waitForTimeout(300)
    await page.locator('.q-menu .q-item').filter({ hasText: /Profile|個人資料/ }).click()
    await page.waitForTimeout(500)
    const nameField2 = page.locator('.q-dialog .q-field').filter({ hasText: /Name|名稱/ }).locator('input')
    await nameField2.clear()
    await nameField2.fill('')
    await page.locator('.q-dialog .q-card .q-card__actions .q-btn').filter({ hasText: /^OK$/i }).click()
    await page.waitForTimeout(1500)
  })

  test('should close dialog on Cancel', async ({ page }) => {
    await openProfileDialog(page)

    await page.locator('.q-dialog .q-card .q-card__actions .q-btn').filter({ hasText: /Cancel|取消/i }).click()
    await page.waitForTimeout(500)

    await expect(page.locator('.q-dialog')).not.toBeVisible()
  })

  test('should validate invalid JSON in info field', async ({ page }) => {
    await openProfileDialog(page)

    const infoField = page.locator('.q-dialog .q-field').filter({ hasText: /Info|資訊/ }).locator('textarea')
    await infoField.fill('not valid json')
    await infoField.press('Tab')
    await page.waitForTimeout(300)

    // Should show validation error
    await expect(page.locator('.q-dialog .q-field--error')).toBeVisible()
  })
})

/*
 * Core 0.6.1: self dev role and external account bindings. The server must enable `auth.selfDev`
 * (the deployment does); the GUI flag is set by rewriting `js/config.js`. Bindings and the 403
 * responses of other server configurations are mocked, because E2E has no external provider.
 */

const SELF_USER = { account: 'e2eselfdev', password: 'test1234', name: 'E2E Self Dev' }
const BINDING = { provider: 'google', subject: 'e2e-subject', email: 'e2e@example.com', createdAt: '2026-12-01T00:00:00.000Z' }

/** Turn on the GUI's Developer toggle for this page. */
async function enableSelfDevFlag(page) {
  await page.route('**/js/config.js', async (route) => {
    const response = await route.fetch()
    const body = `${await response.text()}\nwindow.config.auth.selfDev = true\n`
    await route.fulfill({ response, body })
  })
}

/** CORS headers for a mocked cross-origin coremgr response. */
function corsHeaders(route) {
  return {
    'access-control-allow-origin': route.request().headers().origin || '*',
    'access-control-allow-headers': 'Authorization, Content-Type',
    'access-control-allow-methods': 'GET, POST, PATCH, DELETE',
  }
}

/** Answer the given coremgr request with JSON, passing preflight and other methods through. */
async function mockCoremgr(page, pattern, method, status, json) {
  await page.route(pattern, async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders(route) })
    } else if (req.method() === method) {
      await route.fulfill({ status, headers: corsHeaders(route), json })
    } else {
      await route.continue()
    }
  })
}

const profileDialog = (page) => page.getByTestId('profile-dialog')
const clientMenuItem = (page) => page.locator('.q-drawer a[href$="#/core/client"]')

async function saveProfileDialog(page) {
  await page.getByTestId('profile-ok').click()
  await page.waitForTimeout(1500)
}

test.describe.serial('Profile: self dev role and external accounts', () => {
  let userId = ''

  async function cleanup(page) {
    const id = await findUserId(page, SELF_USER.account)
    if (id) await coremgrApi(page, 'DELETE', `/api/v1/user/${id}`)
  }

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage()
    await login(page)
    await cleanup(page)
    const res = await coremgrApi(page, 'POST', '/api/v1/user', {
      data: { account: SELF_USER.account, password: SELF_USER.password, name: SELF_USER.name, info: { team: 'e2e' } },
    })
    expect(res.status).toBe(200)
    userId = res.body.data.userId
    await page.close()
  })

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage()
    await login(page)
    await cleanup(page)
    await page.close()
  })

  test('should hide the Developer toggle without the GUI flag', async ({ page }) => {
    await login(page, SELF_USER)
    await openProfileDialog(page)
    await expect(profileDialog(page)).toBeVisible()
    await expect(page.getByTestId('profile-dev')).toHaveCount(0)
  })

  test('should show Info and keep it after a name-only save', async ({ page }) => {
    await login(page, SELF_USER)
    await openProfileDialog(page)
    await expect(page.getByTestId('profile-info')).toHaveValue(/"team": "e2e"/)
    await page.getByTestId('profile-name').fill('E2E Self Dev Renamed')
    await saveProfileDialog(page)
    await expect(profileDialog(page)).toHaveCount(0)

    const res = await coremgrApi(page, 'GET', '/api/v1/user')
    expect(res.body.data.name).toBe('E2E Self Dev Renamed')
    expect(res.body.data.info).toEqual({ team: 'e2e' })
  })

  test('should switch the dev role and the menus with it', async ({ page }) => {
    await enableSelfDevFlag(page)
    await login(page, SELF_USER)
    await expect(clientMenuItem(page)).toHaveCount(0)

    // On: the Client page becomes available.
    await openProfileDialog(page)
    await page.getByTestId('profile-dev').click()
    await saveProfileDialog(page)
    await expect(clientMenuItem(page)).toHaveCount(1)
    await navigateTo(page, '/core/client')
    await expect(page).toHaveURL(/#\/core\/client$/)
    await waitForTableLoad(page)

    // Off on the Client page: back home, and the menu item is gone.
    await openProfileDialog(page)
    await expect(page.getByTestId('profile-dev')).toHaveAttribute('aria-checked', 'true')
    await page.getByTestId('profile-dev').click()
    await saveProfileDialog(page)
    await expect(page).toHaveURL(/#\/home$/)
    await expect(clientMenuItem(page)).toHaveCount(0)
  })

  test('should list external accounts and hide the password', async ({ page }) => {
    await mockCoremgr(page, '**/coremgr/api/v1/user/identity', 'GET', 200, { data: [BINDING] })
    await login(page, SELF_USER)
    await openProfileDialog(page)
    await expect(page.getByTestId('profile-identities')).toContainText('google')
    await expect(page.getByTestId('profile-identities')).toContainText('e2e@example.com')
    await expect(page.getByTestId('profile-password')).toHaveCount(0)
  })

  test('should explain a 403 for the dev role', async ({ page }) => {
    await enableSelfDevFlag(page)
    await mockCoremgr(page, '**/coremgr/api/v1/user', 'PATCH', 403, { code: 'err_perm', message: 'cannot change roles by yourself' })
    await login(page, SELF_USER)
    await openProfileDialog(page)
    await page.getByTestId('profile-dev').click()
    await saveProfileDialog(page)
    await expect(page.locator('.q-dialog__message')).toContainText('does not allow users to change their developer role')
    await expect(profileDialog(page)).toBeVisible()
  })

  test('should explain a 403 for the password', async ({ page }) => {
    await mockCoremgr(page, '**/coremgr/api/v1/user', 'PATCH', 403, { code: 'err_perm', message: 'users of external accounts cannot set passwords' })
    await login(page, SELF_USER)
    await openProfileDialog(page)
    await page.getByTestId('profile-password').fill('newpass1234')
    await saveProfileDialog(page)
    await expect(page.locator('.q-dialog__message')).toContainText('Users bound to external accounts cannot set passwords')
    await expect(profileDialog(page)).toBeVisible()
  })

  test('should note external accounts in the admin edit dialog', async ({ page }) => {
    expect(userId).not.toBe('')
    await mockCoremgr(page, `**/coremgr/api/v1/user/${userId}/identity`, 'GET', 200, { data: [BINDING] })
    await login(page)
    await navigateTo(page, '/core/user')
    await waitForTableLoad(page)
    const row = page.locator('.q-table tbody tr', { hasText: SELF_USER.account })
    await row.locator('button').filter({ has: page.locator('.q-icon', { hasText: /^edit$/ }) }).click()
    await expect(page.getByTestId('user-external-note')).toContainText('google')
  })
})
