import type { DataSet } from '@server/types'

import type { ToLevel } from './levels'

export type LevelChange = { iso3: string; from: number | null; to: number | null }

export const diffLevels = (oldValues: DataSet['values'], newValues: DataSet['values'], toLevel: ToLevel) => {
  const compared = Object.keys(oldValues).filter(iso3 => iso3 in newValues)
  const changed: LevelChange[] = compared
    .map(iso3 => ({ iso3, from: toLevel(oldValues[iso3]), to: toLevel(newValues[iso3]) }))
    .filter(({ from, to }) => from !== to)

  return {
    changed,
    added: Object.keys(newValues).filter(iso3 => !(iso3 in oldValues)),
    removed: Object.keys(oldValues).filter(iso3 => !(iso3 in newValues)),
    share: compared.length ? changed.length / compared.length : 0,
  }
}
