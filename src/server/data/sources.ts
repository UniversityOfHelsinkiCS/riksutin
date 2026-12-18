import {
  ACADEMIC_FREEDOM_URL,
  HDR_BASE_URL,
  SAFETY_LEVEL_BASE_URL,
  SANCTIONS_URL,
  UNIVERSITIES_URL,
  WJP_BASE_URL,
  WORLDBANK_360_BASE_URL,
  WORLDBANK_BASE_URL,
} from '@userconfig'

export type SourceName =
  | 'hdi'
  | 'academicFreedom'
  | 'ruleOfLaw'
  | 'countries'
  | 'corruption'
  | 'stability'
  | 'sanctions'
  | 'safetyLevel'
  | 'universities'

export type Source = {
  name: SourceName
  label: string
  // <year> and <yy> stand for the year the fetcher probes
  url: string
  kind: 'yearly' | 'live'
  // the newest data year should be at least the current year minus this
  maxAgeYears?: number
  howToFix: string
}

const governanceUrl = (indicator: string) =>
  `${WORLDBANK_360_BASE_URL}/data?DATABASE_ID=WB_WDI&INDICATOR=${indicator}&TIME_PERIOD=<year>&UNIT_MEASURE=SCORE&skip=0`

const refresh = 'then press Refresh in the country data table at /admin/debug.'
const refreshPerCountry = 'then press Refresh on "Per-country data" at /admin/debug.'

const hdiUrl = `${HDR_BASE_URL}/<year>_HDR/HDR<yy>_Composite_indices_complete_time_series.csv`
const ruleOfLawUrl = `${WJP_BASE_URL}/data/<year>.csv`
const countriesUrl = `${WORLDBANK_BASE_URL}/countries?per_page=1000&format=json`
const corruptionUrl = governanceUrl('WB_WDI_GOV_WGI_CC_SC')
const stabilityUrl = governanceUrl('WB_WDI_GOV_WGI_PV_SC')
const safetyLevelUrl = `${SAFETY_LEVEL_BASE_URL}/o/rss?dctype=matkustustiedotteet&countrycode=<code>&lang=fi`

const list: Source[] = [
  {
    name: 'hdi',
    label: 'Human Development Index',
    url: hdiUrl,
    kind: 'yearly',
    maxAgeYears: 2,
    howToFix: `Automatic HDI refresh failed; the last good data is still in use. Check that ${hdiUrl} exists for a recent year and still has the columns \`iso3\` and \`hdi_rank_<year>\`, fix \`src/server/data/upstream/hdi.ts\`, ${refresh}`,
  },
  {
    name: 'academicFreedom',
    label: 'Academic freedom',
    url: ACADEMIC_FREEDOM_URL,
    kind: 'yearly',
    maxAgeYears: 2,
    howToFix: `Automatic academic freedom refresh failed; the last good data is still in use. Check that ${ACADEMIC_FREEDOM_URL} still has the columns \`code\`, \`year\` and \`v2xca_academ__estimate_best\`, fix \`src/server/data/upstream/academicFreedom.ts\`, ${refresh}`,
  },
  {
    name: 'ruleOfLaw',
    label: 'Rule of law',
    url: ruleOfLawUrl,
    kind: 'yearly',
    maxAgeYears: 1,
    howToFix: `Automatic rule of law refresh failed; the last good data is still in use. Check that ${ruleOfLawUrl} exists for a recent year and still has the rows \`Country Code\` and \`WJP Rule of Law Index: Overall Score\`, fix \`src/server/data/upstream/ruleOfLaw.ts\`, ${refresh}`,
  },
  {
    name: 'countries',
    label: 'Country list',
    url: countriesUrl,
    kind: 'live',
    howToFix: `Automatic country list refresh failed; the last good list is still in use. Check that ${countriesUrl} still returns the World Bank country list, fix \`src/server/data/worldbank/util.ts\`, ${refresh}`,
  },
  {
    name: 'corruption',
    label: 'Corruption (WB governance)',
    url: corruptionUrl,
    kind: 'live',
    maxAgeYears: 2,
    howToFix: `Automatic corruption refresh failed; the last good data is still in use. Check that ${corruptionUrl} returns rows with \`REF_AREA\` and \`OBS_VALUE\` for a recent year, fix \`src/server/data/upstream/governance.ts\`, ${refresh}`,
  },
  {
    name: 'stability',
    label: 'Political stability (WB governance)',
    url: stabilityUrl,
    kind: 'live',
    maxAgeYears: 2,
    howToFix: `Automatic political stability refresh failed; the last good data is still in use. Check that ${stabilityUrl} returns rows with \`REF_AREA\` and \`OBS_VALUE\` for a recent year, fix \`src/server/data/upstream/governance.ts\`, ${refresh}`,
  },
  {
    name: 'sanctions',
    label: 'EU sanctions',
    url: SANCTIONS_URL,
    kind: 'live',
    howToFix: `Automatic sanctions refresh failed; the last good data is still in use. Check that ${SANCTIONS_URL} still returns \`{ data, meta }\` with the regimes, fix \`src/server/data/sanctions/sanctionsMap.ts\`, ${refresh}`,
  },
  {
    name: 'safetyLevel',
    label: 'Travel safety level',
    url: safetyLevelUrl,
    kind: 'live',
    howToFix: `Safety level refresh failed; the last known levels are still in use. Check that ${safetyLevelUrl} still returns the travel advisory RSS feed, fix \`src/server/data/safetyLevel.ts\`, ${refreshPerCountry}`,
  },
  {
    name: 'universities',
    label: 'Universities (WHED)',
    url: UNIVERSITIES_URL,
    kind: 'live',
    howToFix: `University list refresh failed; the last known lists are still in use. Check that a POST to ${UNIVERSITIES_URL} with \`Chp1=<country>\` still returns results, fix \`src/server/data/whed/countryUniversities.ts\`, ${refreshPerCountry} If WHED really lists no universities for a country any more, delete the key \`${UNIVERSITIES_URL}?country=<name>\` from the \`caches\` table and Redis; the next refresh stores the empty list.`,
  },
]

export const sources = Object.fromEntries(list.map(source => [source.name, source])) as Record<SourceName, Source>
