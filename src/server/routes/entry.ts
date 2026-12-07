import express from 'express'

import type { EntryValues, RequestWithUser } from '@server/types'
import z from 'zod'
import { Entry, ControlReport, EntryStateChange } from '@dbmodels'
import { riskReEvaluation } from '../util/cron/riskReEvaluation/riskReEvaluation'
import createRiskData, { appendHistorySnapshot } from '../util/algorithm/riskData'
import { getUserDisplayName } from '../util/user'
import adminHandler from '../middleware/admin'
import { createEntry, getEntries, getEntry, getUserEntries, resolveOwnerId } from '../services/entry'
import { OWNER_QUESTION_ID, getOwnerUsername } from '@common/owner'
import {
  controlRaportCheck,
  sendPendingEntryEmail,
  sendControlReportStartedEmail,
  sendStateDecisionEmail,
} from '../util/control_raport_check'
import { sendResult } from '../services/sendResult'
import { CreateControlReportZod, UpdateControlReportZod } from '../../validators/controlReport'
import {
  ENTRY_STATES,
  FROM_STATE_FORM_EDIT,
  FROM_STATE_MANUAL_TRIGGER,
  isEntryStateLocked,
  isEntryExpired,
} from '../../common/entryStates'
const entryRouter = express.Router()

entryRouter.get('/', adminHandler, async (req, res) => {
  const entries = await getEntries()

  // Temp fix for removing unnecessary data slowing down frontend ~10 MB -> 2.5 MB
  entries.forEach(entry => {
    entry.data.country.forEach(country => {
      country.universities = null
    })
    if (entry.Survey) {
      entry.Survey.title = {}
      entry.Survey.text = {}
    }
  })
  return res.send(entries)
})

entryRouter.get('/user', async (req: RequestWithUser, res: any) => {
  const userId = req.user?.id

  await new Promise(resolve => setTimeout(resolve, 500))
  const entries = await getUserEntries(userId)
  return res.status(200).send(entries)
})

entryRouter.get('/:entryId', async (req: RequestWithUser, res: any) => {
  const { entryId } = req.params
  const userId = req.user?.id

  const entry = await getEntry(entryId, userId)

  return res.status(200).send(entry)
})

entryRouter.get('/:entryId/update', async (req: RequestWithUser, res: any) => {
  const { entryId } = req.params
  const userId = req.user?.id

  const entry = await getEntry(entryId, userId)
  const updatedRisks = await riskReEvaluation(entry)

  if (!updatedRisks) {
    return null
  }

  await entry.update({
    data: updatedRisks,
  })

  return res.status(200).send(entry)
})

entryRouter.delete('/:entryId/delete', async (req: RequestWithUser, res: any) => {
  const { entryId } = req.params
  if (!req.user?.isAdmin) {
    throw new Error('Unauthorized')
  }

  const entry = await Entry.findByPk(entryId)

  if (!entry) {
    return res.status(404).send('Entry not found')
  }

  await entry.destroy()

  return res.status(204).send()
})

// endpoint for testing
entryRouter.post('/:surveyId/dryrun', async (req: RequestWithUser, res: any) => {
  const { data } = req.body
  const riskData = await createRiskData(data)
  const { state, parts } = controlRaportCheck(riskData as unknown as any)
  return res.status(201).send({ ...riskData, state, parts })
})

entryRouter.post('/:surveyId', async (req: RequestWithUser, res: any) => {
  const { surveyId } = req.params
  const { data, tuhatData, testVersion, language } = req.body

  const sessionToken = ''
  const userId = req.user?.id

  const riskData = await createRiskData(data)

  if (!riskData) {
    return res.status(500).send('Error when calculating risks')
  }

  const { state: entryState, parts } = controlRaportCheck(riskData, testVersion)
  const updatedData: EntryValues = { sessionToken, data: riskData, tuhatData, testVersion, language, state: entryState }
  const entry = await createEntry(userId, surveyId, updatedData)

  if (entryState === ENTRY_STATES.PENDING) {
    await sendPendingEntryEmail(entry.id, parts, riskData)
  }

  return res.status(201).send(entry.toJSON())
})

entryRouter.put('/:entryId', async (req: RequestWithUser, res: any) => {
  const { entryId } = req.params
  const { data, tuhatData, testVersion } = req.body
  const userId = req.user?.id

  const entry = await getEntry(entryId, userId)

  if (!entry) {
    return res.status(404).send('Entry not found')
  }

  const isAdmin = Boolean(req.user?.isAdmin)

  if (!isAdmin && entry.userId !== userId && entry.ownerId !== userId) {
    throw new Error('Unauthorized: You can only edit your own entries')
  }

  // admins can also edit entries that are locked by their state or expired
  if (!isAdmin) {
    const isStateLocked = isEntryStateLocked(entry.state)
    const isExpired = isEntryExpired(entry.createdAt)
    if (isStateLocked || isExpired) {
      return res.status(403).send('Entry is locked or expired and cannot be edited')
    }
  }

  const riskData = await createRiskData(data)

  if (!riskData) {
    return res.status(500).send('Error when calculating risks')
  }

  const { state: entryState, parts } = controlRaportCheck(riskData, testVersion)
  const shouldTriggerControl = entry.state == null && entryState === ENTRY_STATES.PENDING

  // Store the current state with the timestamp showing when this version was last active
  const previousVersionTimestamp = entry.updatedAt?.toISOString() ?? entry.createdAt.toISOString()

  const updatedRiskData = appendHistorySnapshot(entry.data, riskData, previousVersionTimestamp)

  // move ownership only when this edit changed the owner
  const newOwnerAnswer = riskData.answers[OWNER_QUESTION_ID]
  const newOwnerUsername = getOwnerUsername(newOwnerAnswer)
  const ownerChanged =
    newOwnerUsername && newOwnerUsername !== getOwnerUsername(entry.data.answers?.[OWNER_QUESTION_ID])
  const ownerId = ownerChanged ? await resolveOwnerId(newOwnerAnswer, entry.ownerId) : entry.ownerId

  await entry.update({
    data: updatedRiskData,
    tuhatData,
    testVersion,
    ownerId,
    ...(entry.state == null ? { state: entryState } : {}),
  })

  if (shouldTriggerControl) {
    const changedBy = getUserDisplayName(req.user)
    await EntryStateChange.create({
      entryId: Number(entryId),
      fromState: FROM_STATE_FORM_EDIT,
      toState: ENTRY_STATES.PENDING,
      changedBy,
    })
    await sendPendingEntryEmail(entry.id, parts, riskData)
  }

  return res.status(200).send(entry.toJSON())
})

const SendEmailBodySchema = z.object({
  targets: z.array(z.string()),
})

entryRouter.post('/:entryId/send-email', async (req: RequestWithUser, res: any) => {
  const { entryId } = req.params
  const userId = req.user?.id
  const { targets } = SendEmailBodySchema.parse(req.body)

  const entry = await getEntry(entryId, userId)

  if (!entry) {
    return res.status(404).send('Entry not found')
  }

  await sendResult(entry, targets)

  return res.status(200).send('Email sent')
})

// Control Report routes
entryRouter.post('/:entryId/control-report', adminHandler, async (req: RequestWithUser, res: any) => {
  const { entryId } = req.params
  const userId = req.user?.id
  const { text, adminOnly } = CreateControlReportZod.parse(req.body)

  const entry = await getEntry(entryId, userId)

  if (!entry) {
    return res.status(404).send('Entry not found')
  }

  if (entry.state == null) {
    return res.status(400).send('Control reports can only be added to entries with total risk level 3')
  }

  const newReport = await ControlReport.create({
    entryId: Number(entryId),
    text,
    adminOnly,
    createdBy: getUserDisplayName(req.user),
  })

  if (entry.state === ENTRY_STATES.PENDING) {
    const changedBy = getUserDisplayName(req.user)
    await entry.update({ state: ENTRY_STATES.EXPERT_GROUP })
    await EntryStateChange.create({
      entryId: Number(entryId),
      fromState: ENTRY_STATES.PENDING,
      toState: ENTRY_STATES.EXPERT_GROUP,
      changedBy,
    })
  }

  // Send notification email to filler when manual processing starts
  try {
    await sendControlReportStartedEmail(entry)
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Failed to send control report started notification:', error)
  }

  return res.status(201).send(newReport.toJSON())
})

entryRouter.put('/:entryId/control-report/:reportId', adminHandler, async (req: RequestWithUser, res: any) => {
  const { entryId, reportId } = req.params
  const userId = req.user?.id
  const { text, adminOnly } = UpdateControlReportZod.parse(req.body)

  const entry = await getEntry(entryId, userId)

  if (!entry) {
    return res.status(404).send('Entry not found')
  }

  const report = await ControlReport.findOne({
    where: {
      id: reportId,
      entryId: Number(entryId),
    },
  })

  if (!report) {
    return res.status(404).send('Control report not found')
  }

  await report.update({
    text,
    adminOnly,
  })

  return res.status(200).send(report.toJSON())
})

entryRouter.delete('/:entryId/control-report/:reportId', adminHandler, async (req: RequestWithUser, res: any) => {
  const { entryId, reportId } = req.params
  const userId = req.user?.id

  const entry = await getEntry(entryId, userId)

  if (!entry) {
    return res.status(404).send('Entry not found')
  }

  const report = await ControlReport.findOne({
    where: {
      id: reportId,
      entryId: Number(entryId),
    },
  })

  if (!report) {
    return res.status(404).send('Control report not found')
  }

  await report.destroy()

  return res.status(204).send()
})

entryRouter.post('/:entryId/set-pending', adminHandler, async (req: RequestWithUser, res: any) => {
  const { entryId } = req.params

  const entry = await Entry.findByPk(entryId)

  if (!entry) {
    return res.status(404).send('Entry not found')
  }

  if (entry.state) {
    return res.status(400).send('Entry already has a state set')
  }

  const changedBy = getUserDisplayName(req.user)

  await entry.update({ state: ENTRY_STATES.PENDING })
  await EntryStateChange.create({
    entryId: Number(entryId),
    fromState: FROM_STATE_MANUAL_TRIGGER,
    toState: ENTRY_STATES.PENDING,
    changedBy,
  })

  return res.status(200).send(entry.toJSON())
})

entryRouter.patch('/:entryId/state', adminHandler, async (req: RequestWithUser, res: any) => {
  const { entryId } = req.params
  const { state } = req.body

  if (state !== null && !Object.values(ENTRY_STATES).includes(state)) {
    return res.status(400).send('Invalid state value')
  }

  const entry = await Entry.findByPk(entryId)

  if (!entry) {
    return res.status(404).send('Entry not found')
  }

  const fromState = entry.state ?? null
  const toState = state ?? null
  await entry.update({ state: toState })

  if (toState !== null) {
    const changedBy = getUserDisplayName(req.user)
    await EntryStateChange.create({
      entryId: Number(entryId),
      fromState,
      toState,
      changedBy,
    })
  }

  if (toState === ENTRY_STATES.APPROVED || toState === ENTRY_STATES.BLOCKED) {
    try {
      await sendStateDecisionEmail(entry, toState)
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Failed to send state decision notification:', error)
    }
  }

  return res.status(200).send(entry.toJSON())
})

export default entryRouter
