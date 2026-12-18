/* eslint-disable no-console */
import { cacheSafetyLevel } from './safetyLevel'
import { cacheUniversityData, normalizeCountryName } from './whed/countryUniversities'
import { getCountries } from '../services/countries'
import { recordRun } from './status'

// most countries have universities in WHED, far fewer means its page has changed
const MIN_WITH_UNIVERSITIES = 100

const sleep = (ms: number) => {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export const buildIndividualCountryCaches = async () => {
  console.log('Caching country data: started')

  const countries = await getCountries()
  console.log('No of countries', countries.length)

  const failed = {
    safetyLevel: [] as string[],
    universities: [] as string[],
  }
  const universityErrors: Record<string, string> = {}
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
      failed.universities.push(code)
      universityErrors[code] = (error as Error).message
    }

    await sleep(100)
  }

  console.log('failed:', failed, universityErrors)

  await recordRun('safetyLevel', { failedCodes: failed.safetyLevel })
  const tooFew =
    withUniversities < MIN_WITH_UNIVERSITIES
      ? new Error(`only ${withUniversities}/${countries.length} countries have universities, WHED may have changed`)
      : undefined
  await recordRun('universities', { error: tooFew, failedCodes: failed.universities })

  console.log('caching country data: done')
  return failed
}
