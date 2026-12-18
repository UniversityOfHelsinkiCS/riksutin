import type { DataStatusRow } from '@routes/types'

import { cachedIn, countPermanent } from '../util/redis'
import { getBundled, isBundledSource, type BundledSource } from './bundled'
import { dataSetKey, getStoredDataSet } from './refresh'
import { sources, type SourceName } from './sources'
import { getStatus } from './status'
import { getUrl as safetyLevelKey } from './safetyLevel'
import { getKey as universitiesKey, normalizeCountryName } from './whed/countryUniversities'
import { getCountries } from '../services/countries'
import type { Country } from './upstream/countries'

// per-country sources store one key per country in the country list
const perCountryKeys: Partial<Record<SourceName, (country: Country) => string>> = {
  safetyLevel: ({ iso2Code }) => safetyLevelKey(iso2Code),
  universities: ({ name }) => universitiesKey(normalizeCountryName(name)),
}

type SourceFields = Pick<
  DataStatusRow,
  'year' | 'fetchedAt' | 'bundledYear' | 'cachedCountries' | 'totalCountries' | 'servedFrom' | 'stale'
>

const dataSetFields = async (source: BundledSource): Promise<SourceFields> => {
  const servedFrom = (await cachedIn(dataSetKey(source))) ?? 'bundled'
  const bundled = getBundled(source)
  const { year, fetchedAt } = (await getStoredDataSet(source)) ?? bundled
  const { maxAgeYears } = sources[source]
  const stale = maxAgeYears !== undefined && new Date().getFullYear() - year > maxAgeYears

  return { year, fetchedAt, bundledYear: bundled.year, servedFrom, stale }
}

const perCountryFields = async (toKey: (country: Country) => string): Promise<SourceFields> => {
  const countries = await getCountries()
  const cachedCountries = await countPermanent(countries.map(toKey))
  return {
    cachedCountries,
    totalCountries: countries.length,
    servedFrom: cachedCountries ? 'db' : 'missing',
    stale: false,
  }
}

// countries and sanctions are cached under their URL and fall back to the bundled list
const liveFields = async (source: SourceName): Promise<SourceFields> => ({
  servedFrom: (await cachedIn(sources[source].url)) ?? 'bundled',
  stale: false,
})

const sourceFields = (source: SourceName) => {
  if (isBundledSource(source)) {
    return dataSetFields(source)
  }
  const toKey = perCountryKeys[source]
  return toKey ? perCountryFields(toKey) : liveFields(source)
}

export const getDataStatusRow = async (source: SourceName): Promise<DataStatusRow> => {
  const { name, label, url, kind, howToFix } = sources[source]
  const status = await getStatus(source)

  return {
    name,
    label,
    host: new URL(url).host,
    kind,
    howToFix,
    ...(await sourceFields(source)),
    ...status,
  }
}

export const getDataStatus = () => Promise.all(Object.values(sources).map(({ name }) => getDataStatusRow(name)))
