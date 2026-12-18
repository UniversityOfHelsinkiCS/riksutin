import { NO_CACHE } from '@userconfig'

import { getCached, logCache, setPermanent } from '../../util/redis'
import { reportDataIssue } from '../../util/sentry'
import { fromBundled } from '../bundled/fallback'
import { sources } from '../sources'
import { recordRun } from '../status'
import { fetchCountries, type Country } from '../upstream/countries'

export const countriesKey = sources.countries.url

// university lists are looked up by name, so a renamed country would silently lose its list
const reportRenames = (previous: Country[] | null, countries: Country[]) => {
  const oldNames = new Map(previous?.map(country => [country.id, country.name]))
  const renamed = countries.filter(({ id, name }) => oldNames.has(id) && oldNames.get(id) !== name)
  if (renamed.length) {
    const list = renamed.map(({ id, name }) => `${oldNames.get(id)} → ${name}`).join(', ')
    reportDataIssue(
      'countries-renamed',
      `Country list: the World Bank renamed ${list}. University lists are looked up by name: check that WHED still finds universities under the new name, and if not, add or update it in normalizeCountryName in src/server/data/whed/countryUniversities.ts.`
    )
  }
}

export const cacheCountryData = async () => {
  logCache('fetching', countriesKey)
  try {
    const countries = await fetchCountries()
    reportRenames(await getCached<Country[]>(countriesKey), countries)
    await setPermanent(countriesKey, countries)
    await recordRun('countries')
    return countries
  } catch (error) {
    await recordRun('countries', { error })
    return null
  }
}

export const getCountryData = async (): Promise<Country[]> => {
  const countries = NO_CACHE ? await cacheCountryData() : await getCached<Country[]>(countriesKey)
  return countries ?? fromBundled('countries')
}
