import jsdom from 'jsdom'

import { getCached, getPermanent, logCache, setPermanent } from '../../util/redis'
import logger from '../../util/logger'
import { reportSourceIssueOnce } from '../../util/sentry'
import { UNIVERSITIES_URL, NO_CACHE } from '@userconfig'

export const normalizeCountryName = (countryName: string) => {
  if (countryName === 'United States') {
    return 'United States of America'
  }

  if (countryName === 'Hong Kong SAR, China') {
    return 'China - Hong Kong SAR'
  }

  if (countryName === 'Macao SAR, China') {
    return 'China - Macao SAR'
  }

  if (countryName === 'Taiwan') {
    return 'China - Taiwan'
  }
  if (countryName === "Korea, Dem. People's Rep.") {
    return "Korea (Democratic People's Republic of)"
  }
  if (countryName === 'Korea, Rep.') {
    return 'Korea (Republic of)'
  }
  if (countryName === 'Congo, Dem. Rep.') {
    return 'Congo (Democratic Republic)'
  }
  if (countryName === 'Congo, Rep.') {
    return 'Congo'
  }
  if (countryName === 'Bahamas, The') {
    return 'Bahamas'
  }
  if (countryName === 'Bolivia') {
    return 'Bolivia (Plurinational State of)'
  }
  if (countryName === 'Venezuela, RB') {
    return 'Venezuela (Bolivarian Republic of)'
  }
  if (countryName === 'Yemen, Rep.') {
    return 'Yemen'
  }
  if (countryName === 'Viet Nam') {
    return 'Vietnam'
  }
  if (countryName === 'Egypt, Arab Rep.') {
    return 'Egypt'
  }
  if (countryName === 'Gambia, The') {
    return 'Gambia (The)'
  }
  if (countryName === 'Iran, Islamic Rep.') {
    return 'Iran (Islamic Republic of)'
  }
  if (countryName === 'Kyrgyz Republic') {
    return 'Kyrgyzstan'
  }
  if (countryName === 'Lao PDR') {
    return "Lao People's Democratic Republic"
  }
  if (countryName === 'Puerto Rico') {
    return 'United States of America - Puerto Rico'
  }
  if (countryName === 'Virgin Islands') {
    return 'United States of America - Virgin Islands'
  }
  return countryName
}

export const getKey = (countryName: string) => `${UNIVERSITIES_URL}?country=${countryName}`

// throws on a failure and keeps the stored list
export const cacheUniversityData = async (countryName: string): Promise<string[]> => {
  const key = getKey(countryName)
  logCache('fetching', key)

  const formdata = new FormData()

  formdata.append('Chp1', countryName)
  formdata.append('nbr_ref_pge', '10000')

  const response = await fetch(UNIVERSITIES_URL, {
    method: 'POST',
    body: formdata,
  })

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }

  const html = await response.text()

  const universityNames: string[] = parseHTML(html)

  // some territories have no universities in WHED, losing a list is a failure
  if (!universityNames.length) {
    const stored = (await getPermanent(key)) as string[] | undefined
    if (stored?.length) {
      throw new Error(`no universities, ${stored.length} before`)
    }
  }

  await setPermanent(key, universityNames)

  return universityNames
}

const parseHTML = (html: string): string[] => {
  const { JSDOM } = jsdom
  const dom = new JSDOM(html)

  const filterList = ['Sort by:', 'Results per page:']
  const universities = dom.window.document.querySelectorAll('h3')

  const universityNames = [...universities].map(university => university?.textContent?.trim()).filter(name => !!name)

  const filteredUniversityNames = universityNames.filter(name => !filterList.includes(name))

  return filteredUniversityNames
}

const getCountryUniversities = async (countryName: string | undefined) => {
  if (!countryName) {
    return null
  }

  const normalizedCountryName = normalizeCountryName(countryName)
  const key = getKey(normalizedCountryName)

  try {
    const names = NO_CACHE ? await cacheUniversityData(normalizedCountryName) : await getCached<string[]>(key)
    if (!names) {
      reportSourceIssueOnce(key, 'universities', `No universities for ${normalizedCountryName}, returning null`)
    }
    return names
  } catch (error) {
    logger.error(error)
    return null
  }
}

export default getCountryUniversities
