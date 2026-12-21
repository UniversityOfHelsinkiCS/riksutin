/* eslint-disable no-console */
import express from 'express'
import fs from 'fs/promises'

const app = express()
const PORT = process.env.PORT || 3000
const BROKEN_SANCTIONS = process.env.BROKEN_SANCTIONS || false
const BROKEN_COUNTRIES = process.env.BROKEN_COUNTRIES || false
const BROKEN_INDICATORS = process.env.BROKEN_INDICATORS || false
const BROKEN_UNIVERSITIES = process.env.BROKEN_UNIVERSITIES || false
const BROKEN_UM = process.env.BROKEN_UM | false
// the tests break and fix this one at runtime through /wjp/broken
let brokenWjp = process.env.BROKEN_WJP || false
// requests left before it recovers, unlimited when null
let brokenWjpTimes = null

let sentMail = []

app.use(express.urlencoded({ extended: true }))
app.use(express.json())

app.get('/', async (req, res) => {
  res.send(
    'I am the Riksutin data source mock, if you are looking for riksutin, go to <a href="http://localhost:8000">http://localhost:8000</a>'
  )
})

app.get('/sanctions', async (req, res) => {
  if (BROKEN_SANCTIONS && !req.query.ok) {
    console.log('MOCK sanctions, broken', BROKEN_SANCTIONS)
    return res.status(Number(BROKEN_SANCTIONS)).send({ message: 'errored' })
  }

  const data = await fs.readFile('./data/sanctions.json', 'utf-8')
  console.log('MOCK sanctions')
  return res.json(JSON.parse(data))
})

app.get('/countries', async (req, res) => {
  if (BROKEN_COUNTRIES && !req.query.ok) {
    console.log('MOCK countries, broken', BROKEN_COUNTRIES)
    return res.status(Number(BROKEN_COUNTRIES)).send({ message: 'errored' })
  }

  const data = await fs.readFile('./data/worldbank_countries.json', 'utf-8')
  console.log('MOCK countries')
  return res.json(JSON.parse(data))
})

app.post('/universities', async (req, res) => {
  if (BROKEN_UNIVERSITIES && !req.query.ok) {
    console.log('MOCK universities, broken', BROKEN_UNIVERSITIES)
    return res.status(Number(BROKEN_UNIVERSITIES)).send({ message: 'errored' })
  }

  const { country } = req.query
  const html = await fs.readFile('./data/univ.html', 'utf-8')
  res.set('Content-Type', 'text/html; charset=UTF-8')
  console.log('MOCK universities', country)
  return res.send(html)
})

app.post('/pate/upload', async (req, res) => {
  console.log('MOCK pate upload')
  res.json({ message: 'success' })
})

app.post('/pate', async (req, res) => {
  const { body } = req
  console.log('MOCK pate', body)
  sentMail.push(body)
  res.json({ message: 'success' })
})

app.get('/pate', async (req, res) => {
  res.json(sentMail)
})

app.get('/pate/reset', async (req, res) => {
  sentMail = []
  res.json([])
})

// eslint-disable-next-line consistent-return
app.get('/wb360/data', async (req, res) => {
  // source     data?DATABASE_ID=WB_WDI&INDICATOR=${indicator}&TIME_PERIOD=2023&UNIT_MEASURE=SCORE&skip=0
  const { INDICATOR: indicatorCode, TIME_PERIOD: year } = req.query

  const valid = ['ZMB', 'AFG', 'CHN', 'BLR', 'SWE', 'DNK', 'NOR']

  /*
    ZMB: Sambia
    AFG: Afganistan
    CHN: Kiina
    BLR: Valko-Venäjä (Belarus)
    SWE: Ruotsi
    DNK: Tanska
    NOR: Norja
  */

  console.log('MOCK', indicatorCode)

  if (BROKEN_INDICATORS && !req.query.ok) {
    console.log('MOCK country indicators, broken', BROKEN_INDICATORS)
    return res.status(Number(BROKEN_INDICATORS)).send({ message: 'errored' })
  }

  // the fixtures are from 2023, later years are not published yet
  if (Number(year) > 2023) {
    return res.json({ count: 0, value: [] })
  }

  const ind = indicatorCode.includes('_CC_') ? 'CC' : 'PV'
  const values = await Promise.all(
    valid.map(async code => {
      const data = JSON.parse(await fs.readFile(`./data/indicators_360/${code}_${ind}.json`, 'utf-8'))
      return { REF_AREA: code, OBS_VALUE: data.value[0].OBS_VALUE }
    })
  )

  // the rest are spread evenly so that a test country's score stays roughly its percentile
  const [, countries] = JSON.parse(await fs.readFile('./data/worldbank_countries.json', 'utf-8'))
  const others = countries.map(c => c.id).filter(id => !valid.includes(id))
  others.forEach((code, i) => values.push({ REF_AREA: code, OBS_VALUE: String(((i + 0.5) * 100) / others.length) }))

  res.json({ count: values.length, value: values })
})

app.get('/um/o/rss', async (req, res) => {
  console.log('MOCK UM')
  if (BROKEN_UM && !req.query.ok) {
    console.log('MOCK UM, broken', BROKEN_UM)
    return res.status(Number(BROKEN_UM)).send({ message: 'errored' })
  }

  const xml = await fs.readFile('./data/travelinfo.xml', 'utf-8')
  res.set('Content-Type', 'application/rss+xml;charset=UTF-8')
  return res.send(xml)
})

// the fixtures are the real newest files, trimmed to the columns the fetchers read
const HDR_YEAR = '2026'
const WJP_YEAR = '2026'

app.get('/hdr/:dir/:file', async (req, res) => {
  const { dir, file } = req.params
  console.log('MOCK hdr', dir, file)
  if (dir !== `${HDR_YEAR}_HDR` || file !== `HDR${HDR_YEAR.slice(2)}_Composite_indices_complete_time_series.csv`) {
    return res.status(404).send('not found')
  }

  return res.type('text/csv').send(await fs.readFile('./data/hdr.csv'))
})

app.get('/owid/academic-freedom-index.csv', async (req, res) => {
  console.log('MOCK owid academic freedom')
  return res.type('text/csv').send(await fs.readFile('./data/academic-freedom-index.csv'))
})

app.get('/wjp/broken', async (req, res) => {
  brokenWjp = req.query.status || false
  brokenWjpTimes = req.query.times ? Number(req.query.times) : null
  console.log('MOCK wjp, broken set to', brokenWjp, 'times', brokenWjpTimes)
  res.json({ brokenWjp, brokenWjpTimes })
})

app.get('/wjp/data/:file', async (req, res) => {
  console.log('MOCK wjp', req.params.file)
  if (brokenWjp && !req.query.ok && brokenWjpTimes !== 0) {
    console.log('MOCK wjp, broken', brokenWjp)
    if (brokenWjpTimes !== null) {
      brokenWjpTimes -= 1
    }
    return res.status(Number(brokenWjp)).send({ message: 'errored' })
  }
  if (req.params.file !== `${WJP_YEAR}.csv`) {
    return res.status(404).send('not found')
  }

  return res.type('text/csv').send(await fs.readFile(`./data/wjp_${WJP_YEAR}.csv`))
})

app.listen(PORT, () => {
  console.log('MOCK started in port', PORT)
  console.log('BROKEN_SANCTIONS', BROKEN_SANCTIONS)
  console.log('BROKEN_COUNTRIES', BROKEN_COUNTRIES)
  console.log('BROKEN_UNIVERSITIES', BROKEN_UNIVERSITIES)
  console.log('BROKEN_INDICATORS', BROKEN_INDICATORS)
  console.log('BROKEN_UM', BROKEN_UM)
  console.log('BROKEN_WJP', brokenWjp)
})

process.on('SIGTERM', () => {
  process.exit(0)
})
