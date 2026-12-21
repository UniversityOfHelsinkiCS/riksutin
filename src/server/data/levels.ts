import type { DataSet } from '@server/types'

export type ToLevel = (value: number | undefined) => number | null

// 4 is "Unknown": shown as "?" and left out of the average
export const hdiLevel: ToLevel = rank => {
  if (rank === undefined) {
    return 4
  }
  if (rank <= 64) {
    return 1
  }
  if (rank <= 128) {
    return 2
  }
  return 3
}

export const academicFreedomLevel: ToLevel = value => {
  if (value === undefined) {
    return null
  }
  if (value > 0.66) {
    return 1
  }
  if (value > 0.33) {
    return 2
  }
  return 3
}

export const ruleOfLawLevel: ToLevel = score => {
  if (score === undefined) {
    return null
  }
  if (score < 0.45) {
    return 3
  }
  if (score < 0.7) {
    return 2
  }
  return 1
}

// percentile ranks, see upstream/governance.ts
export const governanceLevel: ToLevel = percentile => {
  if (percentile === undefined) {
    return null
  }
  if (percentile < 100 / 3) {
    return 3
  }
  if (percentile < 200 / 3) {
    return 2
  }
  return 1
}

export const getLevel = (values: DataSet['values'], iso3: string | undefined, toLevel: ToLevel) =>
  toLevel(iso3 ? values[iso3] : undefined)
