import type { DataSet } from '@server/types'

import { ruleOfLawLevel } from '../levels'
import { dataError, fetchNewestYear, parseRows, today } from './util'
import { validateDataSet, type Rules } from './validate'

const CODE_ROW = 'Country Code'
const SCORE_ROW = 'WJP Rule of Law Index: Overall Score'

const rules: Rules = {
  minCountries: 120,
  range: [0, 1],
  toLevel: ruleOfLawLevel,
  anchors: { FIN: 1, DNK: 1, GRC: 2, AFG: 3, VEN: 3 },
}

// transposed: the first column holds the labels, every other column is a country
export const fetchRuleOfLaw = async (): Promise<DataSet> => {
  const { year, url, text } = await fetchNewestYear('ruleOfLaw')
  const rows = new Map(parseRows('ruleOfLaw', url, text).map(([label, ...cells]) => [label, cells]))

  const codes = rows.get(CODE_ROW)
  const scores = rows.get(SCORE_ROW)
  if (!codes || !scores) {
    throw dataError('ruleOfLaw', url, `no "${CODE_ROW}" or "${SCORE_ROW}" row`)
  }

  const values = Object.fromEntries(
    codes
      .map((code, i): [string, number] => [code, parseFloat(scores[i])])
      .filter(([, score]) => Number.isFinite(score))
  )

  return validateDataSet({ source: 'ruleOfLaw', url, year, fetchedAt: today(), values }, rules)
}
