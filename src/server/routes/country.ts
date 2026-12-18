import express from 'express'

import type { CountryData } from '@types'

import { cacheHighRiskCountries } from '../util/cron/highRiskCountries/highRiskCountries'
import { getPermanent } from '../util/redis'
import fetchSafetyLevelData from '../data/safetyLevel'
import getCountryUniversities from '../data/whed/countryUniversities'
import fetchSanctionsData, { cacheSanctionsData } from '../data/sanctions/sanctionsMap'
import { getCountries } from '../services/countries'
import { getYearlyRisks, refreshYearly } from '../data/yearly'
import { refreshers } from '../data/refreshers'
import { getStoredDataSet } from '../data/refresh'
import { getStatus } from '../data/status'
import type { SourceName } from '../data/sources'
import { isBundledSource } from '../data/bundled'
import { getWarnings } from '../services/warning'
import { cacheCountryData } from '../data/worldbank/util'
import adminHandler from '../middleware/admin'
import { cacheWorldbankIndicators, getGovernanceRisks } from '../data/worldbank_api'
import { buildIndividualCountryCaches } from '../data/per_country_cache'

export const getCountryData = async (code: string | undefined): Promise<CountryData | null> => {
  if (!code) {
    return null
  }

  const countries = await getCountries()
  const country = countries.find(country => country.iso2Code === code.toUpperCase())
  const name = country?.name
  const countryId = country?.id

  const { corruption, stability } = await getGovernanceRisks(countryId)

  const { hci, ruleOfLaw, academicFreedom } = await getYearlyRisks(countryId)
  const safetyLevel = await fetchSafetyLevelData(code)
  const universities = await getCountryUniversities(name)
  const sanctions = await fetchSanctionsData(code)

  return {
    name,
    code,
    corruption,
    stability,
    hci,
    safetyLevel,
    universities,
    sanctions,
    academicFreedom,
    ruleOfLaw,
    gdpr: null,
    countryRisk: null,
  }
}

const countryRouter = express.Router()

const warnedCountries = async () => {
  const warnings = await getWarnings()
  const coutries = await getCountries()

  return warnings
    .map(w => w.country)
    .map(id => coutries.find(c => c.iso2Code === id))
    .filter(Boolean)
}

const uniqConcat = (first, second) => {
  const result = [...first]
  for (const c of second) {
    if (!first.map(k => k.iso2Code).includes(c.iso2Code)) {
      result.push(c)
    }
  }

  return result.sort((a, b) => a.name.localeCompare(b.name))
}

countryRouter.get('/highrisk', async (req, res: any) => {
  const warned = await warnedCountries()

  const cached = (await getPermanent('high_risk_countries')) as
    | {
        name: string
        code: string
      }[]
    | undefined

  if (cached) {
    return res.status(200).send(uniqConcat(cached, warned))
  }

  const highRiskCountries = await cacheHighRiskCountries()

  return res.status(200).send(uniqConcat(highRiskCountries, warned))
})

countryRouter.get('/', async (_, res) => {
  const countries = await getCountries()

  return res.status(200).send(countries)
})

countryRouter.get('/:code', async (req, res) => {
  const country = await getCountryData(req.params.code)

  return res.status(200).send(country)
})

countryRouter.get('/:code/new', async (req, res) => {
  const code = req.params.code.toUpperCase()
  const countries = await getCountries()
  const country = countries.find(country => country.iso2Code === code)
  const countryId = country?.id

  const { corruption, stability } = await getGovernanceRisks(countryId)

  return res.status(200).send({ countryId, corruption, stability })
})

countryRouter.get('/cache/flush', adminHandler, async (req, res) => {
  await cacheSanctionsData()
  await cacheCountryData()
  await cacheWorldbankIndicators()
  await refreshYearly('hdi')
  await refreshYearly('academicFreedom')
  await refreshYearly('ruleOfLaw')

  return res.status(200).send({ status: 'OK' })
})

// the year in use, so callers can see a failed refresh kept the old data
const storedYear = async (source: SourceName) =>
  isBundledSource(source) ? ((await getStoredDataSet(source))?.year ?? null) : undefined

countryRouter.post('/data/:source/refresh', adminHandler, async (req, res) => {
  const source = req.params.source as SourceName
  const refresh = Object.keys(refreshers).includes(source) ? refreshers[source] : undefined
  if (!refresh) {
    return res.status(404).send({ error: `No refresh for source ${source}` })
  }

  await refresh({ force: req.body?.force === true })

  return res.status(200).send({ source, status: await getStatus(source), year: await storedYear(source) })
})

countryRouter.get('/cache/debug', adminHandler, async (req, res) => {
  const failed = await buildIndividualCountryCaches()
  return res.status(200).send({ failed })
})

countryRouter.get('/cache/highrisk', adminHandler, async (req, res) => {
  await cacheHighRiskCountries()

  return res.status(200).send({ status: 'OK' })
})

export default countryRouter
