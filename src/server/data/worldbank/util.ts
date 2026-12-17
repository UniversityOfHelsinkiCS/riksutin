import { NO_CACHE } from '@userconfig'

import { getCached, logCache, setPermanent } from '../../util/redis'
import { reportSourceIssue } from '../../util/sentry'
import { fromBundled } from '../bundled/fallback'
import { sources } from '../sources'
import { fetchCountries, type Country } from '../upstream/countries'

export const countriesKey = sources.countries.url

export const cacheCountryData = async () => {
  logCache('fetching', countriesKey)
  try {
    const countries = await fetchCountries()
    await setPermanent(countriesKey, countries)
    return countries
  } catch (error) {
    reportSourceIssue('countries', `Refresh failed: ${(error as Error).message}`)
    return null
  }
}

export const getCountryData = async (): Promise<Country[]> => {
  const countries = NO_CACHE ? await cacheCountryData() : await getCached<Country[]>(countriesKey)
  return countries ?? fromBundled('countries')
}
