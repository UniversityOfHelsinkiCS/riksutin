import { Op } from 'sequelize'
import type { CountryData } from '@types'
import { Entry } from '@dbmodels'
import { EXPIRATION_TIME_MS } from '@common/entryStates'
import logger from '../../logger'
import { reportDataIssue } from '../../sentry'
import { getFillerRecipients } from '../../control_raport_check'
import scheduleCronJob from '../schedule'
import createRiskData, { appendHistorySnapshot } from '../../algorithm/riskData'
import sendAlertEmail from './sendAlertEmail'

const COUNTRY_FACTORS = [
  'corruption',
  'stability',
  'hci',
  'safetyLevel',
  'academicFreedom',
  'ruleOfLaw',
  'sanctions',
] as const

const hasLevel = (value: number | null | undefined) => (value ?? 0) > 0

// a factor that had a level before but not now is a data source failure, not a real risk change
const missingCountryFactors = (before: CountryData | undefined, after: CountryData | undefined) =>
  COUNTRY_FACTORS.filter(factor => hasLevel(before?.[factor]) && !hasLevel(after?.[factor]))

export const riskReEvaluation = async (entry: Entry) => {
  const { answers } = entry.data
  const reCalculatedData = await createRiskData(answers)
  if (!reCalculatedData) {
    return null
  }

  const previousVersionTimestamp = entry.updatedAt?.toISOString() ?? entry.createdAt.toISOString()
  return appendHistorySnapshot(entry.data, reCalculatedData, previousVersionTimestamp)
}

// true when the update was skipped because country data is missing
const reEvaluateEntry = async (entry: Entry) => {
  const updatedRisks = await riskReEvaluation(entry)
  if (!updatedRisks) {
    return false
  }

  const originalTotalRiskLevel = entry.data.risks.find(risk => risk.id === 'total')?.level
  const updatedTotalRiskLevel = updatedRisks.risks.find(risk => risk.id === 'total')?.level

  if (
    originalTotalRiskLevel == null ||
    updatedTotalRiskLevel !== 3 ||
    updatedTotalRiskLevel <= originalTotalRiskLevel
  ) {
    return false
  }

  const missing = missingCountryFactors(entry.data.country?.[0], updatedRisks.country?.[0])
  if (missing.length > 0) {
    logger.warn('Risk recalculation skipped, country data missing', { entryId: entry.id, missing })
    return true
  }

  entry.set('data', updatedRisks)
  entry.changed('data', true)
  await entry.save()

  const recipients = await getFillerRecipients(entry)
  if (recipients.length > 0) {
    await sendAlertEmail(recipients, entry.data.answers[3], entry.id.toString())
  }
  return false
}

const run = async () => {
  logger.info('Recalculating data')
  const entries = await Entry.findAll({
    where: {
      testVersion: false,
      createdAt: { [Op.gt]: new Date(Date.now() - EXPIRATION_TIME_MS) },
    },
  })
  const skipped: number[] = []
  const failed: number[] = []
  for (const entry of entries) {
    try {
      if (await reEvaluateEntry(entry)) {
        skipped.push(entry.id)
      }
    } catch (error) {
      failed.push(entry.id)
      logger.error('Risk recalculation failed', {
        entryId: entry.id,
        error: error instanceof Error ? error.stack : String(error),
      })
    }
  }

  // a permanently missing factor would otherwise hide real risk rises for these entries
  if (skipped.length > 0) {
    reportDataIssue('reevaluation', `Risk recalculation skipped for ${skipped.length} entries, country data missing`, {
      entryIds: skipped,
    })
  }
  if (failed.length > 0) {
    reportDataIssue('reevaluation-error', `Risk recalculation failed for ${failed.length} entries`, {
      entryIds: failed,
    })
  }
  logger.info('Recalculation done')
}

const startRiskCron = () => {
  const cronTime = '0 12 * * 1'
  logger.info('Cron job scheduled')
  return scheduleCronJob(cronTime, run)
}

export default startRiskCron
