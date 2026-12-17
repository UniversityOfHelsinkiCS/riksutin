import { NO_CACHE, SANCTIONS_URL } from '@userconfig'
import { getCached, logCache, setPermanent } from '../../util/redis'
import { reportSourceIssue } from '../../util/sentry'
import { fromBundled } from '../bundled/fallback'
import { fetchSanctions, type Sanction } from '../upstream/sanctions'

const key = SANCTIONS_URL

// a failure keeps the stored data
export const cacheSanctionsData = async () => {
  logCache('fetching', key)
  try {
    const sanctions = await fetchSanctions()
    await setPermanent(key, sanctions)
    return sanctions
  } catch (error) {
    reportSourceIssue('sanctions', `Refresh failed: ${(error as Error).message}`)
    return null
  }
}

const fetchSanctionsData = async (code: string | undefined): Promise<number> => {
  if (!code) {
    return 1
  }

  const sanctions =
    (NO_CACHE ? await cacheSanctionsData() : await getCached<Sanction[]>(key)) ?? fromBundled('sanctions')
  const listed = sanctions.some(s => s.country_code === code && s.has_lists)

  return listed ? 3 : 1
}

export default fetchSanctionsData
