import { test, expect } from '@playwright/test'
import { login, navigateTo, waitForTableLoad, coremgrApi, findUserId, findUnitId } from './helpers.js'

/*
 * Core 0.5: user verification, unit invitations, joining with a link, members and leaving.
 * The tests share state and run in order.
 */

const INVITEE = { account: 'e2einvitee', password: 'test1234', name: 'E2E Invitee' }
const UNIT_CODE = 'e2einvunit'

/** Remove the invitee and the unit left over from an earlier run. */
async function cleanup(page) {
  const userId = await findUserId(page, INVITEE.account)
  if (userId) await coremgrApi(page, 'DELETE', `/api/v1/user/${userId}`)
  const unitId = await findUnitId(page, UNIT_CODE)
  if (unitId) await coremgrApi(page, 'DELETE', `/api/v1/unit/${unitId}`)
}

/** Material icon names are the icon's text; match the whole name (`group` but not `group_add`). */
function iconText(icon) {
  return new RegExp(`^${icon}$`)
}

function unitRow(page) {
  return page.locator('.q-table tbody tr', { hasText: UNIT_CODE })
}

async function clickRowIcon(page, row, icon) {
  await row.locator('button').filter({ has: page.locator('.q-icon', { hasText: iconText(icon) }) }).click()
  await page.waitForTimeout(500)
}

/** Confirm a `$q.dialog` (the top-most dialog). */
async function confirmDialog(page) {
  await page.locator('.q-dialog .q-card__actions .q-btn').filter({ hasText: /^OK$|^確定$/i }).last().click()
  await page.waitForTimeout(1500)
}

async function loginInvitee(browser, path) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await login(page, { account: INVITEE.account, password: INVITEE.password, path })
  return { context, page }
}

test.describe.serial('Unit invitations and members', () => {
  let joinPath = ''
  let inviteCode = ''

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage()
    await login(page)
    await cleanup(page)
    const res = await coremgrApi(page, 'POST', '/api/v1/unit', { data: { code: UNIT_CODE, name: 'E2E Invite Unit' } })
    expect(res.status).toBe(200)
    await page.close()
  })

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage()
    await login(page)
    await cleanup(page)
    await page.close()
  })

  test('should mark an unverified user as verified', async ({ page }) => {
    await login(page)
    // The add dialog creates verified users; an unverified user needs `expiredAt`.
    const expiredAt = new Date(Date.now() + 86400000).toISOString()
    const res = await coremgrApi(page, 'POST', '/api/v1/user', {
      data: { account: INVITEE.account, password: INVITEE.password, name: INVITEE.name },
      expiredAt,
    })
    expect(res.status).toBe(200)

    await navigateTo(page, '/core/user')
    await waitForTableLoad(page)
    const row = page.locator('.q-table tbody tr', { hasText: INVITEE.account })
    await expect(row.getByTestId('user-status')).toContainText('Unverified')

    // Detail: unverified note
    await clickRowIcon(page, row, 'info')
    await expect(page.getByTestId('user-detail-verification')).toContainText('Unverified')
    await page.locator('.q-dialog .q-card__actions .q-btn').filter({ hasText: /Close|關閉/ }).click()
    await page.waitForTimeout(500)

    // Edit: mark as verified
    await clickRowIcon(page, row, 'edit')
    await page.getByTestId('user-mark-verified').click()
    await page.locator('.q-dialog .q-card__actions .q-btn').filter({ hasText: /^OK$|^確定$/i }).click()
    await page.waitForTimeout(1500)
    await waitForTableLoad(page)
    await expect(row.getByTestId('user-status')).toHaveText(/^\s*Verified\s*$/)
  })

  test('should create an invitation and show the code once', async ({ page }) => {
    await login(page)
    await navigateTo(page, '/core/unit')
    await waitForTableLoad(page)

    await clickRowIcon(page, unitRow(page), 'person_add')
    const dialog = page.getByTestId('unit-invitations-dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByTestId('invite-create').click()

    const result = page.getByTestId('invite-result-dialog')
    await expect(result).toBeVisible()
    await expect(result).toContainText(/shown only once/)
    inviteCode = await result.getByTestId('invite-result-code').inputValue()
    const link = await result.getByTestId('invite-result-link').inputValue()
    expect(inviteCode).not.toBe('')
    expect(link).toContain('#/core/unit-join#code=')
    const url = new URL(link)
    joinPath = `${url.pathname}${url.hash}`
    await result.locator('.q-card__actions .q-btn').filter({ hasText: /Close|關閉/ }).click()
    await page.waitForTimeout(500)

    // The list shows the creator's account and never the code.
    const rows = dialog.getByTestId('invite-row')
    await expect(rows).toHaveCount(1)
    await expect(rows.first().getByTestId('invite-created-by')).toContainText('admin')
    await expect(dialog).not.toContainText(inviteCode)
  })

  test('should join with the link after logging in', async ({ browser }) => {
    expect(joinPath).not.toBe('')
    const { context, page } = await loginInvitee(browser, joinPath)

    // Back on the join page after login, with the code from the link.
    await expect(page.getByTestId('unit-join-page')).toBeVisible()
    await expect(page.getByTestId('unit-join-code')).toHaveValue(inviteCode)
    await page.getByTestId('unit-join-submit').click()

    await expect(page).toHaveURL(/#\/core\/unit$/)
    await waitForTableLoad(page)
    const row = unitRow(page)
    await expect(row).toBeVisible()
    // A member cannot manage the unit.
    await expect(row.locator('.q-icon', { hasText: iconText('person_add') })).toHaveCount(0)
    await expect(row.locator('.q-icon', { hasText: iconText('edit') })).toHaveCount(0)
    await expect(row.locator('.q-icon', { hasText: iconText('delete') })).toHaveCount(0)

    await clickRowIcon(page, row, 'group')
    const members = page.getByTestId('unit-member')
    await expect(members).toHaveCount(2)
    await expect(members.filter({ hasText: 'Owner' })).toContainText('admin')
    await expect(members.filter({ hasText: 'You' })).toContainText(INVITEE.account)
    await expect(page.getByTestId('unit-member-remove')).toHaveCount(0)
    await context.close()
  })

  test('should not join with an invalid code', async ({ browser }) => {
    const { context, page } = await loginInvitee(browser, '/#/core/unit-join')
    await page.getByTestId('unit-join-code').fill('not-a-valid-code')
    await page.getByTestId('unit-join-submit').click()
    // API errors are shown in a dialog with the localized error code.
    await expect(page.locator('.q-dialog')).toContainText('The invitation code is wrong')
    await expect(page).toHaveURL(/#\/core\/unit-join/)
    await context.close()
  })

  test('should show the member account to the owner', async ({ page }) => {
    await login(page)
    await navigateTo(page, '/core/unit')
    await waitForTableLoad(page)

    await clickRowIcon(page, unitRow(page), 'group')
    const member = page.getByTestId('unit-member').filter({ hasText: INVITEE.account })
    await expect(member).toHaveCount(1)
    await expect(member.getByTestId('unit-member-remove')).toBeVisible()
  })

  test('should let a member leave the unit', async ({ browser }) => {
    const { context, page } = await loginInvitee(browser, '/#/core/unit')
    await waitForTableLoad(page)
    await clickRowIcon(page, unitRow(page), 'group')
    await page.getByTestId('unit-leave').click()
    await page.waitForTimeout(500)
    await confirmDialog(page)
    await waitForTableLoad(page)
    await expect(unitRow(page)).toHaveCount(0)
    await context.close()
  })

  test('should revoke an invitation', async ({ page }) => {
    await login(page)
    await navigateTo(page, '/core/unit')
    await waitForTableLoad(page)

    await clickRowIcon(page, unitRow(page), 'person_add')
    const dialog = page.getByTestId('unit-invitations-dialog')
    await dialog.getByTestId('invite-create').click()
    await page.getByTestId('invite-result-dialog').locator('.q-card__actions .q-btn').filter({ hasText: /Close|關閉/ }).click()
    await page.waitForTimeout(500)

    const rows = dialog.getByTestId('invite-row')
    const before = await rows.count()
    expect(before).toBeGreaterThan(0)
    await rows.last().getByTestId('invite-revoke').click()
    await page.waitForTimeout(500)
    await confirmDialog(page)
    await expect(rows).toHaveCount(before - 1)
  })
})
