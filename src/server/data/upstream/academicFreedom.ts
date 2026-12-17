import type { DataSet } from '@server/types'

import { academicFreedomLevel } from '../levels'
import { sources } from '../sources'
import { dataError, fetchFile, isIso3, parseRecords, today } from './util'
import { validateDataSet, type Rules } from './validate'

const VALUE_COLUMN = 'v2xca_academ__estimate_best'

// OWID's own codes, and an entity without one, for countries that have a WB code
const ALIASES: Record<string, string> = { OWID_KOS: 'XKX', 'Palestine/West Bank': 'PSE' }

const rules: Rules = {
  minCountries: 150,
  range: [0, 1],
  toLevel: academicFreedomLevel,
  anchors: { FIN: 1, SWE: 1, SGP: 2, CHN: 3, PRK: 3 },
}

export const fetchAcademicFreedom = async (): Promise<DataSet> => {
  const { url } = sources.academicFreedom
  const text = await fetchFile('academicFreedom', url)
  if (text === null) {
    throw dataError('academicFreedom', url, 'file not found')
  }

  const records = parseRecords('academicFreedom', url, text)
  if (!records.length || !(VALUE_COLUMN in records[0])) {
    throw dataError('academicFreedom', url, `no ${VALUE_COLUMN} column`)
  }

  const latest: Record<string, { year: number; value: number }> = {}
  for (const record of records) {
    const code = ALIASES[record.code] ?? ALIASES[record.entity] ?? record.code
    const year = Number(record.year)
    const value = parseFloat(record[VALUE_COLUMN])
    if (!isIso3(code) || !Number.isFinite(value) || (latest[code] && latest[code].year > year)) {
      continue
    }
    latest[code] = { year, value }
  }

  const entries = Object.entries(latest)
  const dataSet = {
    source: 'academicFreedom',
    url,
    year: Math.max(...entries.map(([, { year }]) => year)),
    fetchedAt: today(),
    values: Object.fromEntries(entries.map(([code, { value }]) => [code, value])),
  }

  return validateDataSet(dataSet, rules)
}
