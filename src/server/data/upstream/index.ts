import type { DataSet } from '@server/types'

import type { BundledSource, LiveBundledSource } from '../bundled'
import { academicFreedomLevel, governanceLevel, hdiLevel, ruleOfLawLevel, type ToLevel } from '../levels'
import { fetchAcademicFreedom } from './academicFreedom'
import { fetchCountries } from './countries'
import { fetchGovernance } from './governance'
import { fetchHdi } from './hdi'
import { fetchRuleOfLaw } from './ruleOfLaw'
import { fetchSanctions } from './sanctions'

// each fetch returns a validated dataset or throws
export const dataSetSources: Record<BundledSource, { fetch: () => Promise<DataSet>; toLevel: ToLevel }> = {
  hdi: { fetch: fetchHdi, toLevel: hdiLevel },
  academicFreedom: { fetch: fetchAcademicFreedom, toLevel: academicFreedomLevel },
  ruleOfLaw: { fetch: fetchRuleOfLaw, toLevel: ruleOfLawLevel },
  corruption: { fetch: () => fetchGovernance('corruption'), toLevel: governanceLevel },
  stability: { fetch: () => fetchGovernance('stability'), toLevel: governanceLevel },
}

type LiveSource = { fetch: () => Promise<unknown>; codes: (data: unknown) => string[] }

const live = <T>(fetch: () => Promise<T>, codes: (data: T) => string[]): LiveSource => ({
  fetch,
  codes: data => codes(data as T),
})

// codes are what the update script compares: countries, or the sanctioned ones
export const liveSources: Record<LiveBundledSource, LiveSource> = {
  countries: live(fetchCountries, countries => countries.map(c => c.id)),
  sanctions: live(fetchSanctions, sanctions =>
    Array.from(new Set(sanctions.filter(s => s.has_lists).map(s => s.country_code)))
  ),
}
