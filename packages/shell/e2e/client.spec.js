import { test, expect } from '@playwright/test'
import { login, navigateTo, waitForTableLoad, clickAddButton, clickDialogOk, clickDialogClose, coremgrApi } from './helpers.js'

/*
 * Core 0.6: a client secret is returned only by create and regenerate, and GET responds
 * `credentials` instead of `clientSecret`. The tests create their own clients (the deployment seeds
 * no longer have a private client), share state and run in order.
 */

const PREFIX = 'E2E Client'
const PUBLIC_NAME = `${PREFIX} Public`
const PRIVATE_NAME = `${PREFIX} Private`

/** Remove the clients left over from an earlier run. */
async function cleanup(page) {
  const res = await coremgrApi(page, 'GET', `/api/v1/client/list?contains=${encodeURIComponent(PREFIX)}&limit=0`)
  for (const client of res.body?.data || []) {
    if (client.name?.startsWith(PREFIX)) {
      await coremgrApi(page, 'DELETE', `/api/v1/client/${client.clientId}`)
    }
  }
}

/**
 * Request a token with the client credentials grant (HTTP Basic). Returns the HTTP status, which
 * proves whether the secret shown in the GUI is the one the server accepts.
 */
async function clientCredentialsStatus(page, clientId, secret) {
  const authBase = await page.evaluate(() => window.config.auth.baseUrl)
  const res = await page.request.post(`${authBase}/oauth2/token`, {
    form: { grant_type: 'client_credentials' },
    headers: { Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}` },
  })
  return res.status()
}

function clientRow(page, name) {
  return page.locator('.q-table tbody tr', { hasText: name })
}

async function clickRowIcon(page, row, icon) {
  await row.locator('button').filter({ has: page.locator('.q-icon', { hasText: new RegExp(`^${icon}$`) }) }).click()
  await page.waitForTimeout(500)
}

/** Fill and submit the add dialog. */
async function addClient(page, name, { credentials = false } = {}) {
  await clickAddButton(page)
  const dialog = page.locator('.q-dialog .q-card')
  await dialog.locator('.q-field').filter({ hasText: /Name|名稱/ }).locator('input').fill(name)
  await dialog.locator('.q-field').filter({ hasText: /Redirect|重導向/i }).locator('input').fill('http://localhost:9000/callback')
  if (credentials) {
    await dialog.locator('.q-toggle').click()
  }
  await clickDialogOk(page)
}

/** Read the one-time secret dialog. */
async function readSecretDialog(page) {
  const dialog = page.getByTestId('client-secret-dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText(/shown only once|只會顯示這一次/)
  const clientId = await dialog.getByTestId('client-secret-client-id').inputValue()
  const secret = await dialog.getByTestId('client-secret-value').inputValue()
  expect(clientId).not.toBe('')
  expect(secret).not.toBe('')
  return { clientId, secret }
}

/** The top-most dialog's button (dialogs can be stacked). */
function topDialogButton(page, label) {
  return page.locator('.q-dialog .q-card__actions .q-btn').filter({ hasText: label }).last()
}

test.describe.serial('Client Management Page', () => {
  let privateClient = { clientId: '', secret: '' }

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage()
    await login(page)
    await cleanup(page)
    await page.close()
  })

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage()
    await login(page)
    await cleanup(page)
    await page.close()
  })

  test.beforeEach(async ({ page }) => {
    await login(page)
    await navigateTo(page, '/core/client')
    await waitForTableLoad(page)
  })

  test('should display client list and toolbar', async ({ page }) => {
    await expect(page.locator('.q-table')).toBeVisible()
    // The GUI's own client from config.js
    const currentClientId = await page.evaluate(() => window.config.auth.clientId)
    await expect(page.locator('.q-table tbody')).toContainText(currentClientId)
    await expect(page.locator('button[title="Refresh"], button[title="重新整理"]')).toBeVisible()
    await expect(page.locator('button[title="Add"], button[title="新增"]')).toBeVisible()
    await expect(page.locator('button[title="Export CSV"], button[title="匯出 CSV"]')).toBeVisible()
  })

  test('should create a public client without a secret dialog', async ({ page }) => {
    await addClient(page, PUBLIC_NAME)
    await waitForTableLoad(page)

    await expect(page.getByTestId('client-secret-dialog')).toHaveCount(0)
    await expect(clientRow(page, PUBLIC_NAME)).toContainText(/Public|公開/)
  })

  test('should show the secret of a new private client once', async ({ page }) => {
    await addClient(page, PRIVATE_NAME, { credentials: true })
    privateClient = await readSecretDialog(page)

    // Escape must not close it (the secret would be lost).
    await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
    await expect(page.getByTestId('client-secret-dialog')).toBeVisible()

    // The shown secret is the real one.
    expect(await clientCredentialsStatus(page, privateClient.clientId, privateClient.secret)).toBe(200)

    await page.getByTestId('client-secret-close').click()
    await expect(page.getByTestId('client-secret-dialog')).toHaveCount(0)

    // The list and the detail show the type, never the secret.
    await waitForTableLoad(page)
    const row = clientRow(page, PRIVATE_NAME)
    await expect(row).toContainText(/Private|私密/)
    await clickRowIcon(page, row, 'info')
    await expect(page.getByTestId('client-detail-type')).toHaveText(/Private|私密/)
    await expect(page.locator('.q-dialog')).not.toContainText(privateClient.secret)
    await clickDialogClose(page)

    // Core does not return the secret any more.
    const res = await coremgrApi(page, 'GET', `/api/v1/client/${privateClient.clientId}`)
    expect(res.body?.data?.credentials).toBe(true)
    expect(res.body?.data).not.toHaveProperty('clientSecret')
  })

  test('should regenerate the secret after a confirmation', async ({ page }) => {
    expect(privateClient.secret).not.toBe('')
    await clickRowIcon(page, clientRow(page, PRIVATE_NAME), 'edit')
    const editName = page.locator('.q-dialog .q-card').first().locator('.q-field').filter({ hasText: /Name|名稱/ }).locator('input')
    await editName.fill(`${PRIVATE_NAME} Unsaved`)

    // Cancel: nothing is sent, the old secret still works.
    await page.getByTestId('client-regen-secret').click()
    await expect(page.locator('.q-dialog').last()).toContainText(/stops working immediately|立即失效/)
    await topDialogButton(page, /Cancel|取消/).click()
    await page.waitForTimeout(500)
    await expect(page.getByTestId('client-secret-dialog')).toHaveCount(0)
    expect(await clientCredentialsStatus(page, privateClient.clientId, privateClient.secret)).toBe(200)

    // Confirm: a new secret is shown and replaces the old one.
    await page.getByTestId('client-regen-secret').click()
    await topDialogButton(page, /^OK$|^確定$/).click()
    const regenerated = await readSecretDialog(page)
    expect(regenerated.clientId).toBe(privateClient.clientId)
    expect(regenerated.secret).not.toBe(privateClient.secret)
    await page.getByTestId('client-secret-close').click()
    await page.waitForTimeout(500)

    // The edit dialog is still open with the unsaved change.
    await expect(editName).toHaveValue(`${PRIVATE_NAME} Unsaved`)
    await topDialogButton(page, /Cancel|取消/).click()

    expect(await clientCredentialsStatus(page, privateClient.clientId, regenerated.secret)).toBe(200)
    expect(await clientCredentialsStatus(page, privateClient.clientId, privateClient.secret)).not.toBe(200)
  })

  test('should not show the delete button for the current client', async ({ page }) => {
    const currentClientId = await page.evaluate(() => window.config.auth.clientId)
    const row = page.locator('.q-table tbody tr').filter({
      has: page.locator('td', { hasText: new RegExp(`^\\s*${currentClientId}\\s*$`) }),
    })
    await expect(row).toHaveCount(1)
    await expect(row.locator('button').filter({ has: page.locator('.q-icon', { hasText: /^delete$/ }) })).toHaveCount(0)
  })

  test('should delete a created client', async ({ page }) => {
    await clickRowIcon(page, clientRow(page, PUBLIC_NAME), 'delete')
    await expect(page.locator('.q-dialog')).toContainText(/confirm|確認/i)
    await topDialogButton(page, /Delete|刪除/i).click()
    await page.waitForTimeout(1500)
    await waitForTableLoad(page)
    await expect(clientRow(page, PUBLIC_NAME)).toHaveCount(0)
  })
})
