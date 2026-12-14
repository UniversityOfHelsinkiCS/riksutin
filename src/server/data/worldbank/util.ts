/* eslint-disable no-console */
import { getPermanent, setPermanent } from '../../util/redis'
import { WORLDBANK_BASE_URL, NO_CACHE, LOG_CACHE, inProduction } from '@userconfig'
import * as Sentry from '@sentry/node'

const params = 'per_page=1000&format=json'

/* countries */

export const getCountryData = async () => {
  const url = `${WORLDBANK_BASE_URL}/countries?${params}`

  const cached = await getPermanent(url)

  if (!NO_CACHE && cached) {
    if (LOG_CACHE) {
      console.log('FROM CACHE', url)
    }
    return cached
  }

  if (LOG_CACHE) {
    console.log('fetch HTTP REQUEST ', url)
  }

  const data = await cacheCountryData()

  return data
}

export const cacheCountryData = async () => {
  const url = `${WORLDBANK_BASE_URL}/countries?${params}`

  if (LOG_CACHE) {
    console.log('HTTP REQUEST ', url)
  }

  try {
    const response = await fetch(url)
    const [_, data] = await response.json()

    const countries = data
      .filter(({ region }) => region.value !== 'Aggregates')
      .map(c => ({ id: c.id, name: c.name, iso2Code: c.iso2Code }))

    await setPermanent(url, countries)

    return countries
  } catch (error) {
    console.log('failed caching: HTTP get', url, error)
    if (inProduction) {
      Sentry.captureException(error)
    }
    return []
  }
}
