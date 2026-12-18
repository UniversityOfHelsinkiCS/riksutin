import type { DataSet } from '@server/types'

import type { ToLevel } from '../levels'
import { sources, type SourceName } from '../sources'
import { isIso3 } from './util'

const WELL_KNOWN = ['FIN', 'USA', 'CHN']

export type Rules = {
  minCountries: number
  range: [number, number]
  toLevel: ToLevel
  // countries far from every threshold in recent years
  anchors: Record<string, number>
}

export const validateDataSet = (dataSet: DataSet, rules: Rules) => {
  const { values } = dataSet
  const codes = Object.keys(values)
  const [min, max] = rules.range
  const problems: string[] = []

  if (codes.length < rules.minCountries) {
    problems.push(`only ${codes.length} countries, expected at least ${rules.minCountries}`)
  }

  const badCodes = codes.filter(code => !isIso3(code))
  if (badCodes.length) {
    problems.push(`codes that are not ISO3: ${badCodes.slice(0, 5).join(', ')}`)
  }

  const outOfRange = codes.filter(code => !(values[code] >= min && values[code] <= max))
  if (outOfRange.length) {
    const sample = outOfRange.slice(0, 5).map(code => `${code}=${values[code]}`)
    problems.push(`${outOfRange.length} values outside ${min}–${max}, e.g. ${sample.join(', ')}`)
  }

  const missing = WELL_KNOWN.filter(code => values[code] === undefined)
  if (missing.length) {
    problems.push(`missing ${missing.join(', ')}`)
  }

  for (const [code, expected] of Object.entries(rules.anchors)) {
    const level = rules.toLevel(values[code])
    // some level functions give a missing country a level
    if (values[code] === undefined) {
      problems.push(`anchor ${code} is missing`)
    } else if (level !== expected) {
      problems.push(`${code} is level ${level} (value ${values[code]}), expected ${expected}`)
    }
  }

  if (problems.length) {
    const label = sources[dataSet.source as SourceName]?.label ?? dataSet.source
    throw new Error(`${label}: validation failed for ${dataSet.url}: ${problems.join('; ')}`)
  }

  return dataSet
}
