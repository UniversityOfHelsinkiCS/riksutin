import { init as initSentry, httpIntegration, expressIntegration, captureMessage } from '@sentry/node'

import { inProduction, inDevelopment, inStaging, inE2EMode, SENTRY_DNS, SENTRY_GIT_SHA } from '@config'
import logger from './logger'

// one Sentry issue per source, however many countries or urls fail
export const reportDataIssue = (source: string, message: string, extra: Record<string, unknown> = {}) => {
  logger.warn(message, { source, ...extra })
  captureMessage(message, { level: 'warning', fingerprint: ['data-source', source], tags: { source }, extra })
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
