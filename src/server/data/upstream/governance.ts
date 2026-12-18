import { WORLDBANK_YEAR } from '@userconfig'
import type { DataSet } from '@server/types'

import { governanceLevel } from '../levels'
import { sources } from '../sources'
import { dataError, fetchOk, notFoundError, probeYears, today, yearUrl } from './util'
import { validateDataSet, type Rules } from './validate'

export type GovernanceSource = 'corruption' | 'stability'

// a full response has ~207 countries, far fewer means the year isn't published yet
const MIN_COUNTRIES = 150

const rules: Record<GovernanceSource, Rules> = {
  corruption: {
    minCountries: MIN_COUNTRIES,
    range: [0, 100],
    toLevel: governanceLevel,
    anchors: { DNK: 1, NOR: 1, AFG: 3 },
  },
  stability: {
    minCountries: MIN_COUNTRIES,
    range: [0, 100],
    toLevel: governanceLevel,
    anchors: { NOR: 1, AFG: 3 },
  },
}

// scores are absolute, the risk thresholds were made for percentile ranks
const toPercentiles = (scores: [string, number][]): DataSet['values'] => {
  const sorted = scores.map(([, score]) => score).sort((a, b) => a - b)
  const below = (score: number) => sorted.findIndex(s => s >= score)

  return Object.fromEntries(scores.map(([code, score]) => [code, (100 * below(score)) / (sorted.length - 1)]))
}

// null when the year has no full data yet
const fetchYear = async (source: GovernanceSource, url: string) => {
  const data = await (await fetchOk(source, url)).json()
  if (!Array.isArray(data?.value)) {
    throw dataError(source, url, 'no value array in response')
  }
  if (data.count > data.value.length) {
    throw dataError(source, url, `paged response, got ${data.value.length}/${data.count} rows`)
  }

  // parseFloat turns null, '' and text into NaN, Number('') would be 0
  const scores: [string, number][] = data.value
    .map(v => [v.REF_AREA, parseFloat(v.OBS_VALUE)])
    .filter(([, score]) => Number.isFinite(score))

  return scores.length < MIN_COUNTRIES ? null : scores
}

// WORLDBANK_YEAR pins a year, otherwise the newest full year
export const fetchGovernance = async (source: GovernanceSource): Promise<DataSet> => {
  const years = WORLDBANK_YEAR ? [Number(WORLDBANK_YEAR)] : probeYears()
  const tried: string[] = []

  for (const year of years) {
    const url = yearUrl(sources[source].url, year)
    const scores = await fetchYear(source, url)
    if (scores) {
      // values are percentiles computed here, not the raw scores
      const dataSet = { source, url, year, fetchedAt: today(), values: toPercentiles(scores) }
      return validateDataSet(dataSet, rules[source])
    }
    tried.push(url)
  }

  throw notFoundError(source, tried)
}
