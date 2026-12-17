import type { DataSet } from '@server/types'

import type { BundledSource } from '../bundled'
import { academicFreedomLevel, hdiLevel, ruleOfLawLevel, type ToLevel } from '../levels'
import { fetchAcademicFreedom } from './academicFreedom'
import { fetchHdi } from './hdi'
import { fetchRuleOfLaw } from './ruleOfLaw'

// each fetch returns a validated dataset or throws
export const yearlySources: Record<BundledSource, { fetch: () => Promise<DataSet>; toLevel: ToLevel }> = {
  hdi: { fetch: fetchHdi, toLevel: hdiLevel },
  academicFreedom: { fetch: fetchAcademicFreedom, toLevel: academicFreedomLevel },
  ruleOfLaw: { fetch: fetchRuleOfLaw, toLevel: ruleOfLawLevel },
}
