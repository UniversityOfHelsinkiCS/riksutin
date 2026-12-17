import { WORLDBANK_YEAR } from '@userconfig'

import { sources } from '../sources'
import { dataError, yearUrl } from './util'

export type GovernanceSource = 'corruption' | 'stability'
export type Percentiles = Record<string, number>

// a full response has ~207 countries, far fewer means the source has changed
const MIN_COUNTRIES = 150

export const governanceUrl = (source: GovernanceSource) => yearUrl(sources[source].url, Number(WORLDBANK_YEAR))

// scores are absolute, the risk thresholds were made for percentile ranks
const toPercentiles = (scores: [string, number][]): Percentiles => {
  const sorted = scores.map(([, score]) => score).sort((a, b) => a - b)
  const below = (score: number) => sorted.findIndex(s => s >= score)

  return Object.fromEntries(scores.map(([code, score]) => [code, (100 * below(score)) / (sorted.length - 1)]))
}

export const fetchGovernance = async (source: GovernanceSource): Promise<Percentiles> => {
  const url = governanceUrl(source)
  const response = await fetch(url)
  if (!response.ok) {
    throw dataError(source, url, `HTTP ${response.status}`)
  }

  const data = await response.json()
  if (data.count > data.value.length) {
    throw dataError(source, url, `paged response, got ${data.value.length}/${data.count} rows`)
  }

  // parseFloat turns null, '' and text into NaN, Number('') would be 0
  const scores: [string, number][] = data.value
    .map(v => [v.REF_AREA, parseFloat(v.OBS_VALUE)])
    .filter(([, score]) => Number.isFinite(score))

  if (scores.length < MIN_COUNTRIES) {
    throw dataError(source, url, `only ${scores.length} countries in response`)
  }

  return toPercentiles(scores)
}
