import { test, expect } from '@playwright/test'

const baseUrl = 'http://localhost:8000'
const mockUrl = 'http://localhost:3000'

test.describe.configure({ mode: 'serial' })

const refresh = async (source: string, body: object = {}) =>
  fetch(`${baseUrl}/api/countries/data/${source}/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

test.describe('data refresh', () => {
  test.beforeEach(async () => {
    await fetch(`${baseUrl}/api/mock/user?type=admin`)
  })

  test.afterEach(async () => {
    await fetch(`${mockUrl}/wjp/broken`)
    await fetch(`${baseUrl}/api/mock/user?type=normal`)
  })

  // the mock serves the real newest files, trimmed
  for (const [source, expectedYear] of [
    ['hdi', 2025],
    ['academicFreedom', 2025],
    ['ruleOfLaw', 2026],
  ] as const) {
    test(`${source} refresh stores the newest year and records the run`, async () => {
      const response = await refresh(source)
      expect(response.status).toBe(200)

      const row = await response.json()
      expect(row.year).toBe(expectedYear)
      expect(row.lastError).toBeUndefined()
      expect(row.lastSuccessAt).toBe(row.lastCheckedAt)
      expect(row.servedFrom).toBe('redis')
    })
  }

  test('a broken source keeps the stored data and records the error', async () => {
    const before = await (await refresh('ruleOfLaw')).json()
    expect(before.lastError).toBeUndefined()

    await fetch(`${mockUrl}/wjp/broken?status=500`)
    const response = await refresh('ruleOfLaw')
    expect(response.status).toBe(200)

    const row = await response.json()
    expect(row.year).toBe(before.year)
    expect(row.lastError).toContain('HTTP 500')
    expect(row.lastErrorKind).toBe('fetch')
    expect(row.lastSuccessAt).toBe(before.lastSuccessAt)
    expect(row.howToFix).toContain('Refresh')
  })

  test('a source that fails once is retried', async () => {
    await fetch(`${mockUrl}/wjp/broken?status=503&times=1`)
    const response = await refresh('ruleOfLaw')
    expect(response.status).toBe(200)

    const row = await response.json()
    expect(row.lastError).toBeUndefined()
    expect(row.lastSuccessAt).toBe(row.lastCheckedAt)
  })

  test('the status lists every source', async () => {
    const response = await fetch(`${baseUrl}/api/countries/data/status`)
    expect(response.status).toBe(200)

    const rows = await response.json()
    const byName = Object.fromEntries(rows.map(row => [row.name, row]))
    expect(Object.keys(byName)).toEqual(
      expect.arrayContaining([
        'hdi',
        'ruleOfLaw',
        'corruption',
        'countries',
        'sanctions',
        'safetyLevel',
        'universities',
      ])
    )
    expect(byName.hdi.year).toBe(2025)
    expect(typeof byName.safetyLevel.cachedCountries).toBe('number')
    expect(byName.safetyLevel.totalCountries).toBeGreaterThan(200)
  })

  test('the admin view shows the data table', async ({ page }) => {
    await page.goto('/admin/debug')
    const table = page.getByTestId('data-status-table')
    await expect(table).toBeVisible()
    await expect(table).toContainText('Human Development Index')
    await expect(page.getByTestId('hand-maintained-lists')).toContainText('adequateProtectionCountries')
  })

  test('an unknown source is not found', async () => {
    const response = await refresh('nonexistent')
    expect(response.status).toBe(404)
  })

  test('is not accessible to a normal user', async () => {
    await fetch(`${baseUrl}/api/mock/user?type=normal`)
    const response = await refresh('ruleOfLaw')
    expect(response.status).toBe(401)
    expect((await fetch(`${baseUrl}/api/countries/data/status`)).status).toBe(401)
  })
})
