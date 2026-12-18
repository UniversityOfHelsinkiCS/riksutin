import { NO_CACHE } from '@userconfig'
import type { DataSet } from '@server/types'

import logger from '../util/logger'
import { dataSetFromBundled } from './bundled/fallback'
import { governanceLevel } from './levels'
import { getStoredDataSet, refreshDataSet } from './refresh'
import { fetchGovernance, type GovernanceSource } from './upstream/governance'

export const refreshGovernance = (source: GovernanceSource, options?: { force?: boolean }) =>
  refreshDataSet(source, () => fetchGovernance(source), governanceLevel, options)

export const cacheWorldbankIndicators = async () => {
  await refreshGovernance('corruption')
  await refreshGovernance('stability')
}

// CI reads the mock directly, the refresh guard would compare it with the real bundled data
const fetchLive = async (source: GovernanceSource) => {
  try {
    return await fetchGovernance(source)
  } catch (error) {
    logger.warn(`Governance fetch failed: ${(error as Error).message}`)
    return null
  }
}

const getDataSet = async (source: GovernanceSource): Promise<DataSet> =>
  (NO_CACHE ? await fetchLive(source) : await getStoredDataSet(source)) ?? dataSetFromBundled(source)

const getCountryIndicator = async (countryCode: string | undefined, source: GovernanceSource) =>
  countryCode ? governanceLevel((await getDataSet(source)).values[countryCode]) : null

export const getGovernanceRisks = async (countryCode: string | undefined) => ({
  corruption: await getCountryIndicator(countryCode, 'corruption'),
  stability: await getCountryIndicator(countryCode, 'stability'),
})
