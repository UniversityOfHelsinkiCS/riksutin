// Country lists kept by hand: nothing refreshes them. All of them are shown at /admin/debug.
// To update one, check it against its source, change its codes if needed and set lastChecked to that day.

import globalSouth from './globalSouth.json'

export type HandMaintainedList = {
  label: string
  // the export the app uses
  name: string
  usedFor: string
  source: string
  sourceUrl?: string
  // YYYY-MM-DD, leave out until someone has checked the list against its source
  lastChecked?: string
  codes: string[]
}

const eu: HandMaintainedList = {
  label: 'EU countries',
  name: 'euCountries',
  usedFor: 'GDPR risk 1 (with the EEA), EU or non-EU dual-use text',
  source: 'European Union, EU countries',
  sourceUrl: 'https://european-union.europa.eu/principles-countries-history/eu-countries_en',
  lastChecked: '2026-12-18',
  codes: [
    'AT',
    'BE',
    'BG',
    'HR',
    'CY',
    'CZ',
    'DK',
    'EE',
    'FI',
    'FR',
    'DE',
    'GR',
    'HU',
    'IE',
    'IT',
    'LV',
    'LT',
    'LU',
    'MT',
    'NL',
    'PL',
    'PT',
    'RO',
    'SK',
    'SI',
    'ES',
    'SE',
  ],
}

const eea: HandMaintainedList = {
  label: 'EEA countries',
  name: 'eeaCountries',
  usedFor: 'GDPR risk 1',
  source: 'EFTA, the EEA Agreement',
  sourceUrl: 'https://www.efta.int/eea',
  lastChecked: '2026-12-18',
  codes: [...eu.codes, 'IS', 'LI', 'NO'],
}

const adequateProtection: HandMaintainedList = {
  label: 'Adequate data protection',
  name: 'adequateProtectionCountries',
  usedFor: 'GDPR risk 2',
  source: 'European Commission, adequacy decisions',
  sourceUrl:
    'https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/adequacy-decisions_en',
  codes: ['AD', 'AR', 'CA', 'FO', 'IM', 'IL', 'NZ', 'KR', 'CH', 'GB', 'UY', 'US'],
}

const globalSouthList: HandMaintainedList = {
  label: 'Global south',
  name: 'globalSouthCountries (globalSouth.json)',
  usedFor: 'A note on the results page',
  source: 'World Population Review, Global South countries',
  sourceUrl: 'https://worldpopulationreview.com/country-rankings/global-south-countries',
  codes: globalSouth.map(c => c.iso2Code),
}

// the names are also written in the texts riskComponent.highRiskCountry and
// controlReportTemplate.riskOption.highRiskCountry (fi.json, en.json): change them together
const highRiskControl: HandMaintainedList = {
  label: 'High-risk countries for control',
  name: 'highRiskControlCountries',
  usedFor:
    'Entries with these countries go to control (pending state). The names are also written in two texts in fi.json and en.json: change them together.',
  source: 'Team decision',
  codes: ['IL', 'RU', 'BY'],
}

// the World Bank list leaves these out; a new one may also need a WHED name in normalizeCountryName
export const extraCountries = [{ id: 'TWN', name: 'Taiwan', iso2Code: 'TW' }]

const extra: HandMaintainedList = {
  label: 'Countries added to the World Bank list',
  name: 'extraCountries',
  usedFor: 'Selectable countries the World Bank list leaves out',
  source: 'Team decision',
  codes: extraCountries.map(c => c.iso2Code),
}

export const handMaintainedLists = [eu, eea, adequateProtection, globalSouthList, highRiskControl, extra]

export const euCountries = eu.codes
export const eeaCountries = eea.codes
export const adequateProtectionCountries = adequateProtection.codes
export const globalSouthCountries = globalSouthList.codes
export const highRiskControlCountries = highRiskControl.codes
