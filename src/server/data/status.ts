import logger from '../util/logger'
import { plural } from '../util/plural'
import { getCached, setPermanent } from '../util/redis'
import { reportSourceIssue } from '../util/sentry'
import type { SourceName } from './sources'
import { FetchError } from './upstream/util'

export type DataStatus = {
  lastCheckedAt: string
  lastSuccessAt?: string
  lastError?: string
  lastErrorKind?: 'fetch' | 'data' | 'guard'
  failedCodes?: string[]
}

type RunOutcome = {
  error?: unknown
  extra?: Record<string, unknown>
  // per-country sources: the countries that failed in this run
  failedCodes?: string[]
}

// the big-change guard rejected the refresh; an admin can force it
export class GuardError extends Error {}

const statusKey = (source: SourceName) => `data-status:${source}`

export const getStatus = (source: SourceName) => getCached<DataStatus>(statusKey(source))

// an unreachable source is reported on its second failed run in a row, bad data right away
const reportError = (
  source: SourceName,
  error: unknown,
  previous: DataStatus | null,
  extra: Record<string, unknown>
) => {
  const message = error instanceof Error ? error.message : String(error)
  const kind = error instanceof FetchError ? 'fetch' : error instanceof GuardError ? 'guard' : 'data'

  if (kind !== 'fetch') {
    reportSourceIssue(source, `Refresh failed: ${message}`, extra)
  } else if (previous?.lastError) {
    reportSourceIssue(source, `Refresh failed twice in a row: ${message}`, extra)
  } else {
    logger.warn(`Refresh failed, reported if the next run fails too: ${message}`, { source })
  }

  return { lastError: message, lastErrorKind: kind } as const
}

const reportRepeatedCodes = (source: SourceName, failedCodes: string[], previous: DataStatus | null) => {
  const repeated = failedCodes.filter(code => previous?.failedCodes?.includes(code))
  if (repeated.length) {
    reportSourceIssue(
      source,
      `Refresh failed for ${plural(repeated.length, 'country', 'countries')} two runs in a row`,
      {
        failedCodes: repeated,
      }
    )
  } else if (failedCodes.length) {
    logger.warn(
      `Refresh failed for ${plural(failedCodes.length, 'country', 'countries')}, reported if they fail again`,
      {
        source,
        failedCodes,
      }
    )
  }
}

export const recordRun = async (source: SourceName, { error, extra = {}, failedCodes }: RunOutcome = {}) => {
  const previous = await getStatus(source)
  const now = new Date().toISOString()

  const errorFields = error ? reportError(source, error, previous, extra) : {}
  if (failedCodes) {
    reportRepeatedCodes(source, failedCodes, previous)
  }

  const status: DataStatus = {
    lastCheckedAt: now,
    lastSuccessAt: error ? previous?.lastSuccessAt : now,
    ...errorFields,
    ...(failedCodes?.length ? { failedCodes } : {}),
  }
  await setPermanent(statusKey(source), status)
  return status
}
