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

      const { status, year } = await response.json()
      expect(year).toBe(expectedYear)
      expect(status.lastError).toBeUndefined()
      expect(status.lastSuccessAt).toBe(status.lastCheckedAt)
    })
  }

  test('a broken source keeps the stored data and records the error', async () => {
    const before = await (await refresh('ruleOfLaw')).json()
    expect(before.status.lastError).toBeUndefined()

    await fetch(`${mockUrl}/wjp/broken?status=500`)
    const response = await refresh('ruleOfLaw')
    expect(response.status).toBe(200)

    const { status, year } = await response.json()
    expect(year).toBe(before.year)
    expect(status.lastError).toContain('HTTP 500')
    expect(status.lastErrorKind).toBe('fetch')
    expect(status.lastSuccessAt).toBe(before.status.lastSuccessAt)
  })

  test('an unknown source is not found', async () => {
    const response = await refresh('nonexistent')
    expect(response.status).toBe(404)
  })

  test('is not accessible to a normal user', async () => {
    await fetch(`${baseUrl}/api/mock/user?type=normal`)
    const response = await refresh('ruleOfLaw')
    expect(response.status).toBe(401)
  })
})
