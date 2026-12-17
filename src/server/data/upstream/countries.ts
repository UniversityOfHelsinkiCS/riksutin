import { sources } from '../sources'
import { dataError } from './util'

export type Country = { id: string; name: string; iso2Code: string }

// the World Bank lists 217 economies besides the aggregates
const MIN_COUNTRIES = 200

export const fetchCountries = async (): Promise<Country[]> => {
  const { url } = sources.countries
  const response = await fetch(url)
  if (!response.ok) {
    throw dataError('countries', url, `HTTP ${response.status}`)
  }

  const [, data] = await response.json()
  const countries: Country[] = (Array.isArray(data) ? data : [])
    .filter(({ region }) => region?.value !== 'Aggregates')
    .map(({ id, name, iso2Code }) => ({ id, name, iso2Code }))

  if (countries.length < MIN_COUNTRIES) {
    throw dataError('countries', url, `only ${countries.length} countries, expected at least ${MIN_COUNTRIES}`)
  }

  return countries
}
