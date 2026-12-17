import type { DataSet } from '@server/types'

import hdi from './hdi.json'
import academicFreedom from './academicFreedom.json'
import ruleOfLaw from './ruleOfLaw.json'

const bundled = { hdi, academicFreedom, ruleOfLaw } satisfies Record<string, DataSet>

export type BundledSource = keyof typeof bundled

export const getBundled = (source: BundledSource): DataSet => bundled[source]
