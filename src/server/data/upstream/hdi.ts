import type { DataSet } from '@server/types'

import { hdiLevel } from '../levels'
import { dataError, fetchNewestYear, parseRecords, today } from './util'
import { validateDataSet, type Rules } from './validate'

const rules: Rules = {
  minCountries: 150,
  range: [1, 250],
  toLevel: hdiLevel,
  anchors: { FIN: 1, NOR: 1, DZA: 2, AFG: 3, SSD: 3 },
}

export const fetchHdi = async (): Promise<DataSet> => {
  const { url, text } = await fetchNewestYear('hdi', 'latin1')
  const records = parseRecords('hdi', url, text)

  const rankYears = Object.keys(records[0] ?? {})
    .map(column => /^hdi_rank_(\d{4})$/.exec(column)?.[1])
    .filter(year => year !== undefined)
    .map(Number)
  if (!records.length || !('iso3' in records[0]) || !rankYears.length) {
    throw dataError('hdi', url, 'no iso3 or hdi_rank_<year> column')
  }

  // year is the data year, not the report year (HDR26 has hdi_rank_2025), like the other sources
  const year = Math.max(...rankYears)
  const values = Object.fromEntries(
    records
      .filter(record => !record.iso3.startsWith('ZZ'))
      .map((record): [string, number] => [record.iso3, parseInt(record[`hdi_rank_${year}`], 10)])
      .filter(([, rank]) => Number.isFinite(rank))
  )

  return validateDataSet({ source: 'hdi', url, year, fetchedAt: today(), values }, rules)
}
