import { extraCountries } from '@common/countryLists'

import { getCountryData } from '../data/worldbank/util'

export const getCountries = async () => {
  const countries = await getCountryData()
  const extraToAdd = extraCountries.filter(e => !countries.some(c => c.iso2Code === e.iso2Code))
  return [...countries, ...extraToAdd]
}
