import { SANCTIONS_URL } from '@userconfig'

import { dataError, fetchOk } from './util'

export type Sanction = { country_code: string; has_lists: boolean }

// countries that have had EU sanction regimes for years
const WELL_KNOWN = ['AF', 'BY', 'CN']

export const sanctionedCodes = (sanctions: Sanction[]) =>
  Array.from(new Set(sanctions.filter(s => s.has_lists).map(s => s.country_code)))

export const fetchSanctions = async (): Promise<Sanction[]> => {
  const url = SANCTIONS_URL
  const response = await fetchOk('sanctions', url)
  const { data } = await response.json()
  if (!Array.isArray(data)) {
    throw dataError('sanctions', url, 'no data array in response')
  }

  // thematic regimes have no country
  const sanctions: Sanction[] = data
    .filter(regime => regime.country?.data?.code)
    .map(regime => ({ country_code: regime.country.data.code, has_lists: regime.has_lists }))

  const missing = WELL_KNOWN.filter(code => !sanctions.some(s => s.country_code === code))
  if (missing.length) {
    throw dataError('sanctions', url, `missing ${missing.join(', ')}`)
  }

  return sanctions
}
