import { NO_CACHE, SANCTIONS_URL } from '@userconfig'
import logger from '../../util/logger'
import { getCached, logCache, setPermanent } from '../../util/redis'
import { notifySlack } from '../../util/slack'
import { getLiveBundled } from '../bundled'
import { fromBundled } from '../bundled/fallback'
import { recordRun } from '../status'
import { fetchSanctions, sanctionedCodes, type Sanction } from '../upstream/sanctions'
import { getCountryData } from '../worldbank/util'

const key = SANCTIONS_URL

const notifyChanges = async (previous: Sanction[], next: Sanction[]) => {
  const before = sanctionedCodes(previous)
  const after = sanctionedCodes(next)
  const added = after.filter(code => !before.includes(code))
  const removed = before.filter(code => !after.includes(code))
  if (!added.length && !removed.length) {
    return
  }

  const countries = await getCountryData()
  const names = (codes: string[]) =>
    codes.map(code => `${countries.find(c => c.iso2Code === code)?.name ?? code} (${code})`).join(', ')
  const parts = [added.length && `added ${names(added)}`, removed.length && `removed ${names(removed)}`]
  await notifySlack(`EU sanctions changed: ${parts.filter(Boolean).join('; ')}.`)
}

// a failure keeps the stored data
export const cacheSanctionsData = async () => {
  logCache('fetching', key)
  try {
    const sanctions = await fetchSanctions()
    const previous = (await getCached<Sanction[]>(key)) ?? getLiveBundled('sanctions')
    await setPermanent(key, sanctions)
    try {
      await notifyChanges(previous, sanctions)
    } catch (error) {
      logger.warn(`Slack notification for sanctions failed: ${(error as Error).message}`)
    }
    await recordRun('sanctions')
    return sanctions
  } catch (error) {
    await recordRun('sanctions', { error })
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
