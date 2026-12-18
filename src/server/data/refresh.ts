import type { DataSet } from '@server/types'

import logger from '../util/logger'
import { getCached, logCache, setPermanent } from '../util/redis'
import { reportDataIssue } from '../util/sentry'
import { notifySlack } from '../util/slack'
import { plural } from '../util/plural'
import { countReEvaluatedEntries } from '../util/cron/riskReEvaluation/reEvaluatedEntries'
import { getBundled, type BundledSource } from './bundled'
import { dataSetFromBundled } from './bundled/fallback'
import { diffLevels, type LevelChange } from './levelDiff'
import type { ToLevel } from './levels'
import { sources } from './sources'
import { GuardError, recordRun } from './status'
import { getCountryData } from './worldbank/util'

// real yearly updates change 5–13% of countries, more means our parser broke
export const BIG_CHANGE_SHARE = 0.25

const LISTED_CHANGES = 10

export const dataSetKey = (source: BundledSource) => `dataset:${source}`

export const getStoredDataSet = (source: BundledSource) => getCached<DataSet>(dataSetKey(source))

// what requests read; never fetches upstream
export const readDataSet = async (source: BundledSource) =>
  (await getStoredDataSet(source)) ?? dataSetFromBundled(source)

const getCurrentDataSet = async (source: BundledSource) => (await getStoredDataSet(source)) ?? getBundled(source)

const describeChanges = async (changed: LevelChange[]) => {
  const countries = await getCountryData()
  const byIso3 = new Map(countries.map(country => [country.id, country]))
  const listed = changed
    .slice(0, LISTED_CHANGES)
    .map(({ iso3, from, to }) => `${byIso3.get(iso3)?.name ?? iso3} ${from}→${to}`)
  const more = changed.length > LISTED_CHANGES ? `, and ${changed.length - LISTED_CHANGES} more` : ''
  const iso2Codes = changed.map(({ iso3 }) => byIso3.get(iso3)?.iso2Code).filter(code => code !== undefined)

  return { list: `${listed.join(', ')}${more}`, iso2Codes }
}

const entriesSentence = async (iso2Codes: string[]) => {
  try {
    const count = await countReEvaluatedEntries(iso2Codes)
    return ` ${plural(count, 'existing entry is', 'existing entries are')} in these countries and will be recalculated on Monday (risk-rise emails may follow).`
  } catch (error) {
    logger.warn(`Counting entries for the Slack message failed: ${(error as Error).message}`)
    return ''
  }
}

const notifyChanges = async (source: BundledSource, current: DataSet, next: DataSet, changed: LevelChange[]) => {
  if (next.year === current.year && !changed.length) {
    return
  }

  const { label } = sources[source]
  const heading =
    next.year === current.year
      ? `${label} revised (${next.year}).`
      : `${label} updated: ${current.year} → ${next.year}.`

  if (!changed.length) {
    await notifySlack(`${heading} No country changed risk level.`)
    return
  }

  const { list, iso2Codes } = await describeChanges(changed)
  const entries = await entriesSentence(iso2Codes)
  await notifySlack(
    `${heading} ${plural(changed.length, 'country', 'countries')} changed risk level: ${list}.${entries}`
  )
}

// the one failure a probe can't see: upstream moved the newest file and the probe keeps finding an old one
export const checkStaleness = async (source: BundledSource) => {
  const { label, maxAgeYears, howToFix } = sources[source]
  const { year } = await getCurrentDataSet(source)
  const age = new Date().getFullYear() - year
  if (maxAgeYears !== undefined && age > maxAgeYears) {
    reportDataIssue(
      `stale-${source}`,
      `${label}: the data in use is from ${year}, more than ${maxAgeYears} years old; upstream may have moved its newest file. ${howToFix}`,
      { year, maxAgeYears }
    )
  }
}

const sample = (changed: LevelChange[]) =>
  changed.slice(0, LISTED_CHANGES).map(({ iso3, from, to }) => `${iso3} ${from}→${to}`)

const refresh = async (
  source: BundledSource,
  fetchDataSet: () => Promise<DataSet>,
  toLevel: ToLevel,
  force: boolean
) => {
  const { label } = sources[source]

  let next: DataSet
  try {
    next = await fetchDataSet()
  } catch (error) {
    await recordRun(source, { error })
    return null
  }

  const current = await getCurrentDataSet(source)

  if (next.year < current.year) {
    const error = new Error(
      `${label}: the newest year upstream (${next.year}) is older than the one in use (${current.year}); the newest file has moved or vanished (${next.url})`
    )
    await recordRun(source, { error })
    return null
  }

  const { changed, share } = diffLevels(current.values, next.values, toLevel)
  if (share > BIG_CHANGE_SHARE && !force) {
    const percent = Math.round(share * 100)
    const error = new GuardError(
      `${label}: ${changed.length} countries (${percent}%) would change risk level from ${current.year} to ${next.year}, more than ${BIG_CHANGE_SHARE * 100}% points to a parser bug, e.g. ${sample(changed).join(', ')}. If the change is real, refresh with force`
    )
    await recordRun(source, { error, extra: { changed: changed.length, share, sample: sample(changed) } })
    return null
  }

  await setPermanent(dataSetKey(source), next)
  try {
    await notifyChanges(source, current, next, changed)
  } catch (error) {
    logger.warn(`Slack notification for ${source} failed: ${(error as Error).message}`)
  }
  await recordRun(source)
  return next
}

// keeps the data in use on any failure; force skips only the big-change guard
export const refreshDataSet = async (
  source: BundledSource,
  fetchDataSet: () => Promise<DataSet>,
  toLevel: ToLevel,
  { force = false } = {}
) => {
  logCache('fetching', dataSetKey(source))
  try {
    return await refresh(source, fetchDataSet, toLevel, force)
  } finally {
    await checkStaleness(source)
  }
}
