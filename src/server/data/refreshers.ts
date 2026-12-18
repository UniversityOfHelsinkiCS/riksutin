import { cacheSanctionsData } from './sanctions/sanctionsMap'
import type { SourceName } from './sources'
import { cacheCountryData } from './worldbank/util'
import { refreshGovernance } from './worldbank_api'
import { refreshYearly } from './yearly'

type Refresh = (options: { force?: boolean }) => Promise<unknown>

// force only matters for the datasets with levels; per-country sources refresh together in /cache/debug
export const refreshers: Partial<Record<SourceName, Refresh>> = {
  hdi: options => refreshYearly('hdi', options),
  academicFreedom: options => refreshYearly('academicFreedom', options),
  ruleOfLaw: options => refreshYearly('ruleOfLaw', options),
  corruption: options => refreshGovernance('corruption', options),
  stability: options => refreshGovernance('stability', options),
  countries: () => cacheCountryData(),
  sanctions: () => cacheSanctionsData(),
}
