/* eslint-disable no-console */
import { cacheSafetyLevel } from './safetyLevel'
import { cacheUniversityData, normalizeCountryName } from './whed/countryUniversities'
import { getCountryData } from './worldbank/util'
import { reportSourceIssue } from '../util/sentry'

// most countries have universities in WHED, far fewer means its page has changed
const MIN_WITH_UNIVERSITIES = 100

const sleep = (ms: number) => {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export const buildIndividualCountryCaches = async () => {
  console.log('Caching country data: started')

  const countries = await getCountryData()
  console.log('No of countries', countries.length)

  const failed = {
    safetyLevel: [] as string[],
    universities: [] as string[],
  }
  let withUniversities = 0

  for (const { iso2Code: code, name } of countries) {
    const safetyOk = await cacheSafetyLevel(code)
    if (safetyOk < 0) {
      failed.safetyLevel.push(code)
    }

    try {
      const universities = await cacheUniversityData(normalizeCountryName(name))
      if (universities.length) {
        withUniversities++
      }
    } catch (error) {
      failed.universities.push(`${code}: ${(error as Error).message}`)
    }

    await sleep(100)
  }

  console.log('failed:', failed)

  // nothing fails normally, so any failure is worth one alert per run
  for (const [source, failedCodes] of Object.entries(failed) as [keyof typeof failed, string[]][]) {
    if (failedCodes.length > 0) {
      reportSourceIssue(source, `${source} refresh failed for ${failedCodes.length}/${countries.length} countries`, {
        failedCodes,
      })
    }
  }

  if (withUniversities < MIN_WITH_UNIVERSITIES) {
    reportSourceIssue(
      'universities',
      `only ${withUniversities}/${countries.length} countries have universities, WHED may have changed`
    )
  }

  console.log('caching country data: done')
  return failed
}
