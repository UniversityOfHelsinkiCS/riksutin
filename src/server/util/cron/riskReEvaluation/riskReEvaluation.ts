import { Op } from 'sequelize'
import { Entry } from '@dbmodels'
import { EXPIRATION_TIME_MS } from '@common/entryStates'
import logger from '../../logger'
import { getFillerRecipients } from '../../control_raport_check'
import scheduleCronJob from '../schedule'
import createRiskData, { appendHistorySnapshot } from '../../algorithm/riskData'
import sendAlertEmail from './sendAlertEmail'

export const riskReEvaluation = async (entry: Entry) => {
  const { answers } = entry.data
  const reCalculatedData = await createRiskData(answers)
  if (!reCalculatedData) {
    return null
  }

  const previousVersionTimestamp = entry.updatedAt?.toISOString() ?? entry.createdAt.toISOString()
  return appendHistorySnapshot(entry.data, reCalculatedData, previousVersionTimestamp)
}

const reEvaluateEntry = async (entry: Entry) => {
  const updatedRisks = await riskReEvaluation(entry)
  if (!updatedRisks) {
    return
  }

  const originalTotalRiskLevel = entry.data.risks.find(risk => risk.id === 'total')?.level
  const updatedTotalRiskLevel = updatedRisks.risks.find(risk => risk.id === 'total')?.level

  if (
    originalTotalRiskLevel == null ||
    updatedTotalRiskLevel !== 3 ||
    updatedTotalRiskLevel <= originalTotalRiskLevel
  ) {
    return
  }

  entry.set('data', updatedRisks)
  entry.changed('data', true)
  await entry.save()

  const recipients = await getFillerRecipients(entry)
  if (recipients.length > 0) {
    await sendAlertEmail(recipients, entry.data.answers[3], entry.id.toString())
  }
}

const run = async () => {
  logger.info('Recalculating data')
  const entries = await Entry.findAll({
    where: {
      testVersion: false,
      createdAt: { [Op.gt]: new Date(Date.now() - EXPIRATION_TIME_MS) },
    },
  })
  for (const entry of entries) {
    try {
      await reEvaluateEntry(entry)
    } catch (error) {
      logger.error('Risk recalculation failed', {
        entryId: entry.id,
        error: error instanceof Error ? error.stack : String(error),
      })
    }
  }
  logger.info('Recalculation done')
}

const startRiskCron = () => {
  const cronTime = '0 12 * * 1'
  logger.info('Cron job scheduled')
  return scheduleCronJob(cronTime, run)
}

export default startRiskCron
