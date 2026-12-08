import type { EntryValues } from '@server/types'

import { Entry, Survey, User, ControlReport, EntryStateChange } from '@dbmodels'
import { Op } from 'sequelize'

import NotFoundError from '../errors/NotFoundError'
import UnauthorizedError from '../errors/UnauthorizedError'
import { OWNER_QUESTION_ID, getOwnerUsername, type OwnerAnswer } from '@common/owner'

export const getEntriesSummary = async () => {
  const entries = await Entry.findAll({
    attributes: ['id', 'createdAt', 'state', 'testVersion', 'data'],
    order: [['createdAt', 'DESC']],
  })

  return entries.map(({ id, createdAt, state, testVersion, data }) => ({
    id,
    createdAt,
    state,
    testVersion,
    data: {
      answers: data.answers,
      risks: data.risks?.map(({ id: riskId, level }) => ({ id: riskId, level })),
      country: data.country?.map(({ code, gdpr }) => ({ code, gdpr })),
      multilateralCountries: data.multilateralCountries?.map(({ code }) => ({ code })),
    },
  }))
}

export const getUserEntries = async (userId: string): Promise<Entry[]> => {
  const entries = await Entry.findAll({
    where: {
      [Op.or]: [{ userId }, { ownerId: userId }],
    },
    include: [
      Survey,
      {
        model: ControlReport,
        as: 'controlReports',
      },
    ],
    order: [['createdAt', 'DESC']],
  })

  if (!entries) {
    throw new NotFoundError('Entries not found')
  }

  return entries
}

export const getEntry = async (entryId: string, userId: string): Promise<Entry> => {
  const entry = await Entry.findByPk(entryId, {
    include: [
      Survey,
      {
        model: ControlReport,
        as: 'controlReports',
      },
      {
        model: EntryStateChange,
        as: 'stateChanges',
      },
    ],
  })

  if (!entry) {
    throw new NotFoundError('Entry not found')
  }

  const user = await User.findByPk(userId)

  if (entry.userId !== userId && entry.ownerId !== userId && !user?.isAdmin) {
    throw new UnauthorizedError('Unauthorized access')
  }

  return entry
}

export const resolveOwnerId = async (ownerAnswer: unknown, fallbackUserId: string): Promise<string> => {
  const username = getOwnerUsername(ownerAnswer)
  if (!username) {
    return fallbackUserId
  }

  const existing = await User.findByPk(username)
  if (existing) {
    return existing.id
  }

  const { firstName, lastName, email } = ownerAnswer as OwnerAnswer
  const created = await User.create({
    id: username,
    username,
    firstName,
    lastName,
    email,
    language: '',
    lastLoggedIn: new Date(),
    isAdmin: false,
  })
  return created.id
}

export const createEntry = async (userId: string, surveyId: string, body: EntryValues) => {
  const { data, tuhatData, testVersion, language, state } = body
  const sessionToken = ''

  const ownerId = await resolveOwnerId(data.answers[OWNER_QUESTION_ID], userId)

  const newEntry = await Entry.create({
    surveyId: Number(surveyId),
    userId,
    ownerId,
    data,
    sessionToken,
    reminderSent: false,
    tuhatData,
    testVersion,
    language,
    state,
  })

  if (state) {
    await EntryStateChange.create({
      entryId: newEntry.id,
      fromState: null,
      toState: state,
      changedBy: 'system',
    })
  }

  return newEntry
}
