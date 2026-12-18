import { SLACK_WEBHOOK } from '@userconfig'

import logger from './logger'

// never throws, a failed notification must not fail the refresh
export const notifySlack = async (text: string) => {
  if (!SLACK_WEBHOOK) {
    logger.info(`Slack not configured, would notify: ${text}`)
    return
  }

  try {
    const response = await fetch(SLACK_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    if (!response.ok) {
      logger.warn(`Slack notification failed: HTTP ${response.status}`, { text })
    }
  } catch (error) {
    logger.warn(`Slack notification failed: ${(error as Error).message}`, { text })
  }
}
