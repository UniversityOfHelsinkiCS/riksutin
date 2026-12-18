import { NO_CACHE } from '@userconfig'

import { getCached, logCache, setPermanent } from '../../util/redis'
import { fromBundled } from '../bundled/fallback'
import { sources } from '../sources'
import { recordRun } from '../status'
import { fetchCountries, type Country } from '../upstream/countries'

export const countriesKey = sources.countries.url

export const cacheCountryData = async () => {
  logCache('fetching', countriesKey)
  try {
    const countries = await fetchCountries()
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
