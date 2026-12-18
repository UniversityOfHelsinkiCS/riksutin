import { NO_CACHE } from '@userconfig'

import { getBundled } from './bundled'
import { academicFreedomLevel, getLevel, hdiLevel, ruleOfLawLevel } from './levels'
import { readDataSet, refreshDataSet } from './refresh'
import { dataSetSources } from './upstream'

export type YearlySource = 'hdi' | 'academicFreedom' | 'ruleOfLaw'

export const refreshYearly = (source: YearlySource, options?: { force?: boolean }) => {
  const { fetch, toLevel } = dataSetSources[source]
  return refreshDataSet(source, fetch, toLevel, options)
}

// CI reads the bundled files so the tests don't depend on the mock's newer data
const getDataSet = (source: YearlySource) => (NO_CACHE ? getBundled(source) : readDataSet(source))

export const getYearlyRisks = async (countryId: string | undefined) => {
  const [hdi, ruleOfLaw, academicFreedom] = await Promise.all([
    getDataSet('hdi'),
    getDataSet('ruleOfLaw'),
    getDataSet('academicFreedom'),
  ])

  return {
    hci: getLevel(hdi.values, countryId, hdiLevel),
    ruleOfLaw: getLevel(ruleOfLaw.values, countryId, ruleOfLawLevel),
    academicFreedom: getLevel(academicFreedom.values, countryId, academicFreedomLevel),
  }
}
