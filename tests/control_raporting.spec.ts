import { test, expect, type Page, type BrowserContext } from '@playwright/test'

const baseUrl = 'http://localhost:8000'

test.describe.configure({ mode: 'serial' })

test.describe('käsittelytoimenpide feature', () => {
  let page: Page
  let context: BrowserContext
  let entryId: string

  test.beforeAll(async ({ browser }) => {
    // Set mock user to admin
    await fetch(`${baseUrl}/api/mock/user?type=admin`)

    // Delete any existing "Korkean riskin projekti" entries from previous test runs
    const entriesRes = await fetch(`${baseUrl}/api/entries`, {
      headers: { 'Content-Type': 'application/json' },
    })
    const entries = await entriesRes.json()
    for (const entry of entries) {
      if (entry.data?.answers?.['3'] === 'Korkean riskin projekti') {
        // eslint-disable-next-line no-await-in-loop
        await fetch(`${baseUrl}/api/entries/${entry.id}/delete`, { method: 'DELETE' })
      }
    }

    // Reset mail mock
    await fetch('http://localhost:3000/pate/reset')

    context = await browser.newContext({
      recordVideo: { dir: 'test-results/videos', size: { width: 640, height: 480 } },
    })
    page = await context.newPage()
  })

  test.afterAll(async () => {
    // Reset mock user to normal so other tests are not affected
    await fetch(`${baseUrl}/api/mock/user?type=normal`)
    await page.close()
    await context.close()
  })

  test('creating a high risk entry sets PENDING state and sends notification email', async () => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Olen projektin omistaja' }).click()

    const autocompleteInput = page.locator('#unit')
    await autocompleteInput.fill('ti')
    const options = page.locator('.MuiAutocomplete-option')
    await options.filter({ hasText: 'Tietojenkäsittelytieteen osasto' }).first().click()

    await page.locator('[data-cy="choice-select-tuhatOptionNegative"]').click()
    await page.getByTestId('question-tuhatProjText').getByRole('textbox').click()
    await page.getByTestId('question-tuhatProjText').getByRole('textbox').fill('Korkean riskin projekti')

    await page.locator('[data-cy="choice-select-bilateral"]').click()

    await page.getByLabel('Valitse sijaintimaa').click()
    await page.getByRole('option', { name: 'Afghanistan' }).click()

    await page.locator('[data-cy="choice-select-university"]').click()
    await page.getByLabel('Valitse yliopisto').click()
    await page.getByRole('option', { name: 'Kardan University' }).click()

    await page.locator('[data-cy="choice-select-noSuccessfulCollaboration"]').click()
    await page.locator('[data-cy="choice-select-partner"]').click()
    await page.locator('[data-cy="choice-select-agreementNotDone"]').click()

    await page.locator('input[value="education"]').check()
    await page.locator('input[value="educationExport"]').check()

    await page.locator('[data-cy="choice-select-mediumDuration"]').click()
    await page.locator('[data-cy="choice-select-noExternalFunding"]').click()
    await page.locator('[data-cy="choice-select-mediumBudget"]').click()
    await page.locator('[data-cy="choice-select-transferPersonalData"]').click()
    await page.locator('[data-cy="choice-select-noTransferMilitaryKnowledge"]').click()

    await page.locator('[data-cy="choice-select-noEthicalIssues"]').click()

    await page.getByTestId('question-7').getByRole('textbox').click()
    await page.getByTestId('question-7').getByRole('textbox').fill('Testi käsittelytoimenpiteille')

    await page.getByRole('button', { name: 'Tallenna' }).click()
    await expect(page.getByText('Yhteenveto valinnoistasi')).toBeVisible()

    // Extract entryId from URL (e.g. /user/5)
    const url = page.url()
    const match = /\/user\/(\d+)/.exec(url)
    expect(match).toBeTruthy()
    entryId = match![1]

    // Verify notification email was sent
    const response = await fetch('http://localhost:3000/pate')
    const data = await response.json()
    expect(data.length).toBeGreaterThanOrEqual(1)

    const pendingEmail = data.find((m: any) =>
      m.emails?.some((e: any) => e.subject === '[risk-i] Uusi tarkastelua vaativa riskiarvio luotu')
    )
    expect(pendingEmail).toBeTruthy()
  })

  test('user entry page shows PENDING state chip and risk thresholds', async () => {
    await page.goto(`/user/${entryId}`)

    await expect(page.getByTestId('control-reports-section')).toBeVisible()
    await expect(page.getByTestId('entry-state-chip')).toBeVisible()
    await expect(page.getByTestId('entry-state-chip')).toContainText('Edellyttää asiantuntijaryhmän käsittelyä')
    await expect(page.getByTestId('risk-threshold-parts')).toBeVisible()
  })

  test('admin entry page shows PENDING state chip with admin controls', async () => {
    await page.goto(`/admin/entry/${entryId}`)
    await page.waitForLoadState('networkidle')

    await expect(page.getByTestId('control-reports-section')).toBeVisible({ timeout: 10000 })
    await expect(page.getByTestId('entry-state-chip')).toBeVisible()
    await expect(page.getByTestId('entry-state-chip')).toContainText('Edellyttää asiantuntijaryhmän käsittelyä')
    await expect(page.getByTestId('add-report-button')).toBeVisible()
  })

  test('user list page shows PENDING state chip', async () => {
    await page.goto('/user')

    const entryLink = page.getByRole('link', { name: 'Korkean riskin projekti' })
    await expect(entryLink).toBeVisible()

    const stateChips = page.getByTestId('entry-state-chip')
    await expect(stateChips.first()).toBeVisible()
    await expect(stateChips.first()).toContainText('Edellyttää asiantuntijaryhmän käsittelyä')
  })

  test('admin summary page shows PENDING state chip', async () => {
    await page.goto('/admin/summary')

    const stateChips = page.getByTestId('entry-state-chip')
    await expect(stateChips.first()).toBeVisible()
    await expect(stateChips.first()).toContainText('Edellyttää asiantuntijaryhmän käsittelyä')
  })

  test('admin adds a control report and state transitions to EXPERT_GROUP', async () => {
    await fetch(`${baseUrl}/api/mock/user?type=admin`)
    await page.goto(`/admin/entry/${entryId}`)
    await page.waitForLoadState('networkidle')

    // Reset mail mock before adding report
    await fetch('http://localhost:3000/pate/reset')

    // Open the add control report dialog
    await page.getByRole('button', { name: 'Lisää Käsittelytoimenpide' }).click()

    // Fill in the textarea and save
    await page.getByRole('dialog').getByRole('textbox').fill('Tämä on ensimmäinen toimenpide')
    await page.screenshot({ path: 'test-results/debug-before-save.png' })
    await page.getByRole('dialog').getByRole('button', { name: 'Tallenna' }).click()

    // Wait a moment for snackbar or dialog to react
    await page.waitForTimeout(2000)
    await page.screenshot({ path: 'test-results/debug-after-save.png' })

    // Report text should appear in a report card
    await expect(page.getByTestId('control-report-item').getByText('Tämä on ensimmäinen toimenpide')).toBeVisible()

    // State should have auto-transitioned from PENDING to EXPERT_GROUP
    await expect(page.getByTestId('entry-state-chip')).toContainText('Otettu asiantuntijaryhmän käsittelyyn')

    // Filler should receive "käsittely aloitettu" notification email
    const response = await fetch('http://localhost:3000/pate')
    const data = await response.json()
    const startedEmail = data.find((m: any) =>
      m.emails?.some((e: any) => e.subject === '[risk-i] Riskiarvion käsittely aloitettu')
    )
    expect(startedEmail).toBeTruthy()
  })

  test('normal report is visible in user entry page with EXPERT_GROUP state', async () => {
    await page.goto(`/user/${entryId}`)

    await expect(page.getByTestId('control-report-item').getByText('Tämä on ensimmäinen toimenpide')).toBeVisible()
    await expect(page.getByTestId('entry-state-chip')).toContainText('Otettu asiantuntijaryhmän käsittelyyn')
  })

  test('normal report is visible in admin entry page with EXPERT_GROUP state', async () => {
    await page.goto(`/admin/entry/${entryId}`)
    await page.waitForLoadState('networkidle')

    await expect(page.getByTestId('control-report-item').getByText('Tämä on ensimmäinen toimenpide')).toBeVisible()
    await expect(page.getByTestId('entry-state-chip')).toContainText('Otettu asiantuntijaryhmän käsittelyyn')
  })

  test('admin adds an admin-only control report', async () => {
    await fetch('http://localhost:3000/pate/reset')

    // Create admin-only control report via API
    const response = await fetch(`${baseUrl}/api/entries/${entryId}/control-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Tämä on salainen toimenpide', adminOnly: true }),
    })
    expect(response.status).toBe(201)

    // Admin-only report must not notify the filler
    const pateResponse = await fetch('http://localhost:3000/pate')
    expect(await pateResponse.json()).toHaveLength(0)

    // Reload admin entry page to verify
    await page.goto(`/admin/entry/${entryId}`)
    await page.waitForLoadState('networkidle')

    // Admin-only report should appear with the admin-only marker
    await expect(page.getByTestId('control-report-admin-only').getByText('Tämä on salainen toimenpide')).toBeVisible()
    await expect(page.getByTestId('control-report-admin-only')).toBeVisible()
  })

  test('admin-only report is NOT visible in user entry page', async () => {
    await page.goto(`/user/${entryId}`)

    // Normal report should still be visible
    await expect(page.getByTestId('control-report-item').getByText('Tämä on ensimmäinen toimenpide')).toBeVisible()

    // Admin-only report should NOT be visible
    await expect(page.getByText('Tämä on salainen toimenpide')).not.toBeVisible()
  })

  test('admin-only report IS visible in admin entry page', async () => {
    await page.goto(`/admin/entry/${entryId}`)
    await page.waitForLoadState('networkidle')

    await expect(page.getByTestId('control-report-admin-only').getByText('Tämä on salainen toimenpide')).toBeVisible()
    await expect(page.getByTestId('control-report-item').getByText('Tämä on ensimmäinen toimenpide')).toBeVisible()
    await expect(page.getByTestId('control-report-admin-only')).toBeVisible()
  })

  test('making an admin-only report visible sends notification email', async () => {
    const entryRes = await fetch(`${baseUrl}/api/entries/${entryId}`)
    const entry = await entryRes.json()
    const report = entry.controlReports.find((r: any) => r.text === 'Tämä on salainen toimenpide')

    const updateReport = (adminOnly: boolean) =>
      fetch(`${baseUrl}/api/entries/${entryId}/control-report/${report.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: report.text, adminOnly }),
      })

    await fetch('http://localhost:3000/pate/reset')
    expect((await updateReport(false)).status).toBe(200)

    const pateResponse = await fetch('http://localhost:3000/pate')
    const data = await pateResponse.json()
    const startedEmail = data.find((m: any) =>
      m.emails?.some((e: any) => e.subject === '[risk-i] Riskiarvion käsittely aloitettu')
    )
    expect(startedEmail).toBeTruthy()

    // Hiding it again must not notify
    await fetch('http://localhost:3000/pate/reset')
    expect((await updateReport(true)).status).toBe(200)
    const hiddenResponse = await fetch('http://localhost:3000/pate')
    expect(await hiddenResponse.json()).toHaveLength(0)
  })

  test('admin changes entry state to APPROVED', async () => {
    await page.goto(`/admin/entry/${entryId}`)
    await page.waitForLoadState('networkidle')

    // Reset mail mock before state change
    await fetch('http://localhost:3000/pate/reset')

    // Click "Vaihda vaihetta" to open the state selector
    await page.getByRole('button', { name: 'Vaihda vaihetta' }).click()

    // Select APPROVED radio option
    await page.getByLabel('Asia käsitelty, hanke voi edetä käsittelytoimenpiteissä yksilöidyllä tavalla').click()

    // Confirm the state change dialog
    await page.getByRole('dialog').getByRole('button', { name: 'Vahvista' }).click()

    // State chip should now show APPROVED
    await expect(page.getByTestId('entry-state-chip')).toContainText(
      'Asia käsitelty, hanke voi edetä käsittelytoimenpiteissä yksilöidyllä tavalla'
    )

    // Filler should receive "käsitelty" notification email
    const response = await fetch('http://localhost:3000/pate')
    const data = await response.json()
    const decisionEmail = data.find((m: any) =>
      m.emails?.some((e: any) => e.subject === '[risk-i] Riskiarvio käsitelty')
    )
    expect(decisionEmail).toBeTruthy()
  })

  test('state change to APPROVED is reflected in user entry page', async () => {
    await page.goto(`/user/${entryId}`)

    await expect(page.getByTestId('entry-state-chip')).toContainText(
      'Asia käsitelty, hanke voi edetä käsittelytoimenpiteissä yksilöidyllä tavalla'
    )
  })

  test('state change history is visible in admin entry page', async () => {
    await page.goto(`/admin/entry/${entryId}`)
    await page.waitForLoadState('networkidle')

    await expect(page.getByTestId('entry-state-chip')).toContainText(
      'Asia käsitelty, hanke voi edetä käsittelytoimenpiteissä yksilöidyllä tavalla'
    )

    // State change history should show the transitions
    const history = page.getByTestId('state-change-history')
    await expect(history).toBeVisible()
    // Auto-transition: PENDING -> EXPERT_GROUP
    await expect(history).toContainText('Edellyttää asiantuntijaryhmän käsittelyä')
    await expect(history).toContainText('Otettu asiantuntijaryhmän käsittelyyn')
    // Manual transition: EXPERT_GROUP -> APPROVED
    await expect(history).toContainText('Asia käsitelty, hanke voi edetä käsittelytoimenpiteissä yksilöidyllä tavalla')
  })
})

test.describe('manual set-pending button', () => {
  let page: Page
  let context: BrowserContext
  let entryId: string

  test.beforeAll(async ({ browser }) => {
    await fetch(`${baseUrl}/api/mock/user?type=admin`)

    // Delete any existing "Matalan riskin projekti" entries from previous test runs
    const entriesRes = await fetch(`${baseUrl}/api/entries`)
    const entries = await entriesRes.json()
    for (const entry of entries) {
      if (entry.data?.answers?.['3'] === 'Matalan riskin projekti') {
        // eslint-disable-next-line no-await-in-loop
        await fetch(`${baseUrl}/api/entries/${entry.id}/delete`, { method: 'DELETE' })
      }
    }

    await fetch('http://localhost:3000/pate/reset')

    context = await browser.newContext({
      recordVideo: { dir: 'test-results/videos', size: { width: 640, height: 480 } },
    })
    page = await context.newPage()

    // Create a low-risk entry that does NOT trigger automatic PENDING state
    await page.goto('/')
    await page.getByRole('button', { name: 'Olen projektin omistaja' }).click()

    const autocompleteInput = page.locator('#unit')
    await autocompleteInput.fill('ti')
    const options = page.locator('.MuiAutocomplete-option')
    await options.filter({ hasText: 'Tietojenkäsittelytieteen osasto' }).first().click()

    await page.locator('[data-cy="choice-select-tuhatOptionNegative"]').click()
    await page.getByTestId('question-tuhatProjText').getByRole('textbox').click()
    await page.getByTestId('question-tuhatProjText').getByRole('textbox').fill('Matalan riskin projekti')

    await page.locator('[data-cy="choice-select-bilateral"]').click()

    await page.getByLabel('Valitse sijaintimaa').click()
    await page.getByRole('option', { name: 'Germany' }).click()

    await page.locator('[data-cy="choice-select-university"]').click()
    await page.getByLabel('Valitse yliopisto').click()
    const uniOptions = page.locator('.MuiAutocomplete-option')
    await uniOptions.first().click()

    await page.locator('[data-cy="choice-select-successfulCollaboration"]').click()
    await page.locator('[data-cy="choice-select-partner"]').click()
    await page.locator('[data-cy="choice-select-agreementDone"]').click()

    await page.locator('input[value="education"]').check()

    await page.locator('[data-cy="choice-select-mediumDuration"]').click()
    await page.locator('[data-cy="choice-select-noExternalFunding"]').click()
    await page.locator('[data-cy="choice-select-mediumBudget"]').click()
    await page.locator('[data-cy="choice-select-noTransferPersonalData"]').click()
    await page.locator('[data-cy="choice-select-noTransferMilitaryKnowledge"]').click()
    await page.locator('[data-cy="choice-select-noEthicalIssues"]').click()

    await page.getByTestId('question-7').getByRole('textbox').click()
    await page.getByTestId('question-7').getByRole('textbox').fill('Matalan riskin projekti')

    await page.getByRole('button', { name: 'Tallenna' }).click()
    await expect(page.getByText('Yhteenveto valinnoistasi')).toBeVisible()

    const url = page.url()
    const match = /\/user\/(\d+)/.exec(url)
    expect(match).toBeTruthy()
    entryId = match![1]
  })

  test.afterAll(async () => {
    await fetch(`${baseUrl}/api/mock/user?type=normal`)
    await page.close()
    await context.close()
  })

  test('admin sees set-pending button for entry without state', async () => {
    await page.goto(`/admin/entry/${entryId}`)
    await page.waitForLoadState('networkidle')

    await expect(page.getByRole('button', { name: 'Käynnistä käsittelytoimenpide' })).toBeVisible()
    await expect(page.getByTestId('entry-state-chip')).not.toBeVisible()
  })

  test('clicking button opens confirmation dialog', async () => {
    await page.getByRole('button', { name: 'Käynnistä käsittelytoimenpide' }).click()

    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Vahvista' })).toBeVisible()
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Peruuta' })).toBeVisible()
  })

  test('cancelling dialog leaves entry state unchanged', async () => {
    await page.getByRole('dialog').getByRole('button', { name: 'Peruuta' }).click()

    await expect(page.getByRole('dialog')).not.toBeVisible()
    await expect(page.getByRole('button', { name: 'Käynnistä käsittelytoimenpide' })).toBeVisible()
    await expect(page.getByTestId('entry-state-chip')).not.toBeVisible()
  })

  test('confirming sets entry to PENDING state', async () => {
    await page.getByRole('button', { name: 'Käynnistä käsittelytoimenpide' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Vahvista' }).click()

    await expect(page.getByTestId('entry-state-chip')).toBeVisible({ timeout: 10000 })
    await expect(page.getByTestId('entry-state-chip')).toContainText('Edellyttää asiantuntijaryhmän käsittelyä')
    await expect(page.getByRole('button', { name: 'Käynnistä käsittelytoimenpide' })).not.toBeVisible()
  })
})

test.describe('editing entry triggers control process', () => {
  let entryId: string

  const normalUser = {
    id: 'normaltestuser',
    username: 'hy-hlo-22222',
    firstName: 'Matti',
    lastName: 'Luukkainen',
    email: 'matti.luukkainen@helsinki.fi',
    language: 'fi',
    isAdmin: false,
  }

  const lowRiskData = {
    '1': 'Matti Luukkainen',
    '2': normalUser,
    '3': 'Edit Control Trigger Test',
    '4': 'bilateral',
    '6': 'university',
    '8': 'Sweden',
    '9': 'coordinator',
    '10': 'agreementDone',
    '11': ['education'],
    '12': 'shortDuration',
    '13': 'noExternalFunding',
    '16': 'smallBudget',
    '17': 'noTransferPersonalData',
    '20': 'Ahlobait University',
    '23': 'noTransferMilitaryKnowledge',
    '24': 'noSuccessfulCollaboration',
    '25': 'noEthicalIssues',
    faculty: 'H40',
    unit: 'H528',
    tuhatProjectExists: 'tuhatOptionNegative',
  }

  const highRiskData = {
    '1': 'Matti Luukkainen',
    '2': normalUser,
    '3': 'Edit Control Trigger Test',
    '4': 'bilateral',
    '6': 'university',
    '8': 'Afghanistan',
    '9': 'partner',
    '10': 'agreementNotDone',
    '11': ['education', 'educationExport'],
    '12': 'mediumDuration',
    '13': 'noExternalFunding',
    '16': 'mediumBudget',
    '17': 'noTransferPersonalData',
    '20': 'Kardan University',
    '23': 'noTransferMilitaryKnowledge',
    '24': 'noSuccessfulCollaboration',
    '25': 'noEthicalIssues',
    faculty: 'H40',
    unit: 'H528',
    tuhatProjectExists: 'tuhatOptionNegative',
  }

  test.beforeAll(async () => {
    // Use admin to clean up leftover entries from previous runs
    await fetch(`${baseUrl}/api/mock/user?type=admin`)
    const entriesRes = await fetch(`${baseUrl}/api/entries`)
    const entries = await entriesRes.json()
    for (const entry of entries) {
      if (entry.data?.answers?.['3'] === 'Edit Control Trigger Test') {
        // eslint-disable-next-line no-await-in-loop
        await fetch(`${baseUrl}/api/entries/${entry.id}/delete`, { method: 'DELETE' })
      }
    }

    // Switch to normal user for the test
    await fetch(`${baseUrl}/api/mock/user?type=normal`)
    await fetch('http://localhost:3000/pate/reset')
  })

  test.afterAll(async () => {
    // Delete the created entry (requires admin)
    await fetch(`${baseUrl}/api/mock/user?type=admin`)
    if (entryId) {
      await fetch(`${baseUrl}/api/entries/${entryId}/delete`, { method: 'DELETE' })
    }
    await fetch(`${baseUrl}/api/mock/user?type=normal`)
  })

  test('editing a low-risk entry to cross risk threshold sets PENDING and sends notification email', async () => {
    // Create a low-risk entry → no state expected
    const createResponse = await fetch(`${baseUrl}/api/entries/1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: lowRiskData, tuhatData: {} }),
    })
    expect(createResponse.status).toBe(201)
    const createdEntry = await createResponse.json()
    entryId = String(createdEntry.id)
    expect(createdEntry.state).toBeFalsy()

    await fetch('http://localhost:3000/pate/reset')

    // Edit with high-risk data → should trigger control process
    const updateResponse = await fetch(`${baseUrl}/api/entries/${entryId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: highRiskData, tuhatData: {} }),
    })
    expect(updateResponse.status).toBe(200)
    const updatedEntry = await updateResponse.json()

    expect(updatedEntry.state).toBe('PENDING')

    const pateResponse = await fetch('http://localhost:3000/pate')
    const emails = await pateResponse.json()
    const pendingEmail = emails.find((m: any) =>
      m.emails?.some((e: any) => e.subject === '[risk-i] Uusi tarkastelua vaativa riskiarvio luotu')
    )
    expect(pendingEmail).toBeTruthy()
  })

  test('editing a PENDING entry is not allowed', async () => {
    // Attempt to edit again with identical high-risk data; entry is already PENDING
    const updateResponse = await fetch(`${baseUrl}/api/entries/${entryId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: highRiskData, tuhatData: {} }),
    })

    // Expect 403 Forbidden because PENDING entries are locked
    expect(updateResponse.status).toBe(403)
  })
})
