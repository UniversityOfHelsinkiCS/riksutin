/* eslint-disable no-console */
import { LOG_CACHE, NO_CACHE, WORLDBANK_360_BASE_URL, WORLDBANK_YEAR } from '@userconfig'
import { getPermanent, setPermanent } from '../util/redis'
import { reportDataIssue } from '../util/sentry'

const CORRUPTION_INDICATOR = 'WB_WDI_GOV_WGI_CC_SC'
const STABILITY_INDICATOR = 'WB_WDI_GOV_WGI_PV_SC'

// a full response has ~207 countries, far fewer means the source has changed
const MIN_COUNTRIES = 150

type Percentiles = Record<string, number>

const getUrl = (indicator: string) =>
  `${WORLDBANK_360_BASE_URL}/data?DATABASE_ID=WB_WDI&INDICATOR=${indicator}&TIME_PERIOD=${WORLDBANK_YEAR}&UNIT_MEASURE=SCORE&skip=0`

// scores are absolute, the risk thresholds were made for percentile ranks
const toPercentiles = (scores: [string, number][]): Percentiles => {
  const sorted = scores.map(([, score]) => score).sort((a, b) => a - b)
  const below = (score: number) => sorted.findIndex(s => s >= score)

  return Object.fromEntries(scores.map(([code, score]) => [code, (100 * below(score)) / (sorted.length - 1)]))
}

const cacheIndicatorData = async (indicator: string) => {
  const url = getUrl(indicator)
  if (LOG_CACHE) {
    console.log('HTTP REQUEST ', url)
  }

  try {
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }

    const data = await response.json()
    if (data.count > data.value.length) {
      throw new Error(`paged response, got ${data.value.length}/${data.count} rows`)
    }

    // parseFloat turns null, '' and text into NaN, Number('') would be 0
    const scores: [string, number][] = data.value
      .map(v => [v.REF_AREA, parseFloat(v.OBS_VALUE)])
      .filter(([, score]) => Number.isFinite(score))

    if (scores.length < MIN_COUNTRIES) {
      throw new Error(`only ${scores.length} countries in response`)
    }

    const percentiles = toPercentiles(scores)
    await setPermanent(url, percentiles)

    return percentiles
  } catch (error) {
    reportDataIssue('worldbank', `World Bank ${indicator} fetch failed: ${(error as Error).message}`, { url })
    return null
  }
}

export const cacheWorldbankIndicators = async () => {
  await cacheIndicatorData(CORRUPTION_INDICATOR)
  await cacheIndicatorData(STABILITY_INDICATOR)
}

const getPercentiles = async (indicator: string) => {
  const cached = (await getPermanent(getUrl(indicator))) as Percentiles | undefined
  if (!NO_CACHE && cached) {
    return cached
  }

  return cacheIndicatorData(indicator)
}

const riskLevel = (percentile: number) => {
  if (percentile < 100 / 3) {
    return 3
  }
  if (percentile < 200 / 3) {
    return 2
  }
  return 1
}

const getCountryIndicator = async (countryCode: string | undefined, indicator: string) => {
  const percentile = countryCode ? (await getPercentiles(indicator))?.[countryCode] : undefined

  return percentile === undefined ? null : riskLevel(percentile)
}

export const getGovernanceRisks = async (countryCode: string | undefined) => ({
  corruption: await getCountryIndicator(countryCode, CORRUPTION_INDICATOR),
  stability: await getCountryIndicator(countryCode, STABILITY_INDICATOR),
})
