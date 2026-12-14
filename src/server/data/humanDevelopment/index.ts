/* eslint-disable no-console */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const getHumanDevelopmentLocal = (name: string | undefined, id: string | undefined) => {
  try {
    const hdiFilePath = path.join(__dirname, 'hdi.json')
    const hdiData = JSON.parse(fs.readFileSync(hdiFilePath, 'utf8'))
    const countryData = hdiData.find(c => c.countryIsoCode === id)

    const recordIndex = Number(countryData.value)
    const level1 = 64
    const level2 = 128

    if (recordIndex <= level1) {
      return 1
    }
    if (recordIndex <= level2) {
      return 2
    }
    return 3
  } catch (error) {
    console.log('HDI error', error)
    return 3
  }
}

export default getHumanDevelopmentLocal
