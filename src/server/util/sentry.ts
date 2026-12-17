import { init as initSentry, httpIntegration, expressIntegration, captureMessage } from '@sentry/node'

import { inProduction, inDevelopment, inStaging, inE2EMode, SENTRY_DNS, SENTRY_GIT_SHA } from '@config'
import logger from './logger'
import { sources, type SourceName } from '../data/sources'

// one Sentry issue per source, however many countries or urls fail
export const reportDataIssue = (source: string, message: string, extra: Record<string, unknown> = {}) => {
  logger.warn(message, { source, ...extra })
  captureMessage(message, { level: 'warning', fingerprint: ['data-source', source], tags: { source }, extra })
}

export const reportSourceIssue = (source: SourceName, problem: string, extra: Record<string, unknown> = {}) =>
  reportDataIssue(source, `${problem}. ${sources[source].howToFix}`, extra)

const reported = new Set<string>()

// for problems a request would otherwise report every time
export const reportSourceIssueOnce = (key: string, source: SourceName, problem: string) => {
  if (!reported.has(key)) {
    reported.add(key)
    reportSourceIssue(source, problem, { key })
  }
}

const initializeSentry = () => {
  if (!inProduction || inStaging || inE2EMode || inDevelopment) {
    return
  }

  initSentry({
    dsn: SENTRY_DNS,
    release: SENTRY_GIT_SHA,
    integrations: [httpIntegration({ breadcrumbs: true }), expressIntegration()],
    tracesSampleRate: 1.0,
  })
}

export default initializeSentry
