import { NO_CACHE, SANCTIONS_URL } from '@userconfig'
import logger from '../logger'
import { getPermanent } from '../redis'
import { reportDataIssue } from '../sentry'
import scheduleCronJob from './schedule'
import { cacheUnits } from '../../services/faculty'
import { cacheCountryData, countriesKey } from '../../data/worldbank/util'
import { cacheSanctionsData } from '../../data/sanctions/sanctionsMap'
import { buildIndividualCountryCaches } from '../../data/per_country_cache'
import { cacheWorldbankIndicators } from '../../data/worldbank_api'
import { refreshYearly } from '../../data/yearly'
import { dataSetKey } from '../../data/refresh'
import { cacheHighRiskCountries } from './highRiskCountries/highRiskCountries'

const steps = {
  units: cacheUnits,
  countries: cacheCountryData,
  sanctions: cacheSanctionsData,
  worldbank: cacheWorldbankIndicators,
  hdi: () => refreshYearly('hdi'),
  academicFreedom: () => refreshYearly('academicFreedom'),
  ruleOfLaw: () => refreshYearly('ruleOfLaw'),
  perCountry: buildIndividualCountryCaches,
}

export const refreshExternalDataCache = async () => {
  logger.info('cache refresh started')
  // one failing source should not keep the others from refreshing
  for (const [name, step] of Object.entries(steps)) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await step()
    } catch (error) {
      reportDataIssue(`cache-${name}`, `cache refresh failed: ${name}`, {
        error: error instanceof Error ? error.stack : String(error),
      })
    }
  }
  logger.info('cache refresh done')
}

const liveKeys = () => [
  countriesKey,
  dataSetKey('corruption'),
  dataSetKey('stability'),
  dataSetKey('hdi'),
  dataSetKey('academicFreedom'),
  dataSetKey('ruleOfLaw'),
  SANCTIONS_URL,
]

// without a stored copy of every live source, requests would serve the bundled fallbacks
export const warmUpCache = async () => {
  if (NO_CACHE) {
    return
  }

  const stored = await Promise.all(liveKeys().map(key => getPermanent(key)))
  if (stored.every(Boolean)) {
    return
  }

  logger.info('cache warm-up started')
  refreshExternalDataCache()
    .then(() => logger.info('cache warm-up done'))
    .catch(error => logger.error('cache warm-up failed', { error }))
}

const startCacheCron = () => {
  scheduleCronJob('15 18 * * 5', refreshExternalDataCache)
  // this is computed from the per-country data refreshed above
  scheduleCronJob('0 18 * * 1', cacheHighRiskCountries)
  logger.info('Cache cron jobs scheduled')
}

export default startCacheCron
