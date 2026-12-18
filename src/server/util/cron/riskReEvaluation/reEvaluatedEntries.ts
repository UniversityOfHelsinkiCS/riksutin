import { Op, Sequelize } from 'sequelize'

import { Entry } from '@dbmodels'
import { EXPIRATION_TIME_MS } from '@common/entryStates'

// the entries the Monday re-evaluation covers
export const reEvaluatedEntriesWhere = () => ({
  testVersion: false,
  createdAt: { [Op.gt]: new Date(Date.now() - EXPIRATION_TIME_MS) },
})

export const countReEvaluatedEntries = (iso2Codes: string[]) =>
  Entry.count({
    where: {
      [Op.and]: [
        reEvaluatedEntriesWhere(),
        Sequelize.where(Sequelize.literal(`data->'country'->0->>'code'`), { [Op.in]: iso2Codes }),
      ],
    },
  })
