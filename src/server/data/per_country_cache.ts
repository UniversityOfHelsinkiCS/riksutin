/* eslint-disable no-console */
import { cacheSafetyLevel } from './safetyLevel'
import { cacheUniversityData } from './whed/countryUniversities'
import { getCountryData } from './worldbank/util'
import { reportDataIssue } from '../util/sentry'

const sleep = (ms: number) => {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export const buildIndividualCountryCaches = async () => {
  console.log('Caching country data: started')

  const countries = await getCountryData()
  const codes = countries.map(c => c.iso2Code)
  console.log('No of countries', codes.length)

  const failed = {
    safety: [] as string[],
    university: [] as string[],
  }

  for (const code of codes) {
    const country = countries.find(country => country.iso2Code === code)

    const safetyOk = await cacheSafetyLevel(code)
    if (safetyOk < 0) {
      failed.safety.push(code)
    }

    // a network error throws, count it instead of aborting the whole run
    const univOk = await cacheUniversityData(country.name).catch(() => null)
    if (!univOk) {
      failed.university.push(code)
    }

    await sleep(100)
  }

  console.log('failed:', failed)

  // nothing fails normally, so any failure is worth one alert per run
  for (const [source, failedCodes] of Object.entries(failed)) {
    if (failedCodes.length > 0) {
      reportDataIssue(source, `${source} refresh failed for ${failedCodes.length}/${codes.length} countries`, {
        failedCodes,
      })
    }
  }

  console.log('caching country data: done')
  return failed
}
