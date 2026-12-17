import type { DataSet } from '@server/types'

import type { Country } from '../upstream/countries'
import type { Percentiles } from '../upstream/governance'
import type { Sanction } from '../upstream/sanctions'
import hdi from './hdi.json'
import academicFreedom from './academicFreedom.json'
import ruleOfLaw from './ruleOfLaw.json'
import countries from './countries.json'
import corruption from './corruption.json'
import stability from './stability.json'
import sanctions from './sanctions.json'

const bundled = { hdi, academicFreedom, ruleOfLaw } satisfies Record<string, DataSet>

export type BundledSource = keyof typeof bundled

export const getBundled = (source: BundledSource): DataSet => bundled[source]

// the last good data of the live sources, in the shape they are cached in
export type LiveBundled = {
  countries: Country[]
  corruption: Percentiles
  stability: Percentiles
  sanctions: Sanction[]
}

const liveBundled: LiveBundled = { countries, corruption, stability, sanctions }

export type LiveBundledSource = keyof LiveBundled

export const getLiveBundled = <S extends LiveBundledSource>(source: S): LiveBundled[S] => liveBundled[source]
