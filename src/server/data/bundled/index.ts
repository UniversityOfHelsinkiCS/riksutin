import type { DataSet } from '@server/types'

import type { Country } from '../upstream/countries'
import type { Sanction } from '../upstream/sanctions'
import hdi from './hdi.json'
import academicFreedom from './academicFreedom.json'
import ruleOfLaw from './ruleOfLaw.json'
import corruption from './corruption.json'
import stability from './stability.json'
import countries from './countries.json'
import sanctions from './sanctions.json'

const bundled = { hdi, academicFreedom, ruleOfLaw, corruption, stability } satisfies Record<string, DataSet>

export type BundledSource = keyof typeof bundled

export const getBundled = (source: BundledSource): DataSet => bundled[source]

export const isBundledSource = (source: string): source is BundledSource => Object.keys(bundled).includes(source)

// the last good data of the live sources, in the shape they are cached in
export type LiveBundled = {
  countries: Country[]
  sanctions: Sanction[]
}

const liveBundled: LiveBundled = { countries, sanctions }

export type LiveBundledSource = keyof LiveBundled

export const getLiveBundled = <S extends LiveBundledSource>(source: S): LiveBundled[S] => liveBundled[source]
