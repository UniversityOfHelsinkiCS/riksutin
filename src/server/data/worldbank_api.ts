import { NO_CACHE } from '@userconfig'
import { getCached, logCache, setPermanent } from '../util/redis'
import { reportSourceIssue } from '../util/sentry'
import { fromBundled } from './bundled/fallback'
import { fetchGovernance, governanceUrl, type GovernanceSource, type Percentiles } from './upstream/governance'

const cacheGovernance = async (source: GovernanceSource) => {
  const key = governanceUrl(source)
  logCache('fetching', key)
  try {
    const percentiles = await fetchGovernance(source)
    await setPermanent(key, percentiles)
    return percentiles
  } catch (error) {
    reportSourceIssue(source, `Refresh failed: ${(error as Error).message}`)
    return null
  }
}

export const cacheWorldbankIndicators = async () => {
  await cacheGovernance('corruption')
  await cacheGovernance('stability')
}

const getPercentiles = async (source: GovernanceSource) => {
  const percentiles = NO_CACHE ? await cacheGovernance(source) : await getCached<Percentiles>(governanceUrl(source))
  return percentiles ?? fromBundled(source)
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

const getCountryIndicator = async (countryCode: string | undefined, source: GovernanceSource) => {
  const percentile = countryCode ? (await getPercentiles(source))[countryCode] : undefined

  return percentile === undefined ? null : riskLevel(percentile)
}

export const getGovernanceRisks = async (countryCode: string | undefined) => ({
  corruption: await getCountryIndicator(countryCode, 'corruption'),
  stability: await getCountryIndicator(countryCode, 'stability'),
})
