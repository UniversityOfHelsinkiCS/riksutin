/* eslint-disable no-console */
import { writeFileSync } from 'node:fs'

import type { DataSet } from '@server/types'

import { getBundled, type BundledSource } from '../src/server/data/bundled'
import { diffLevels } from '../src/server/data/levelDiff'
import { yearlySources } from '../src/server/data/upstream'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const target = args.find(arg => !arg.startsWith('--'))
const names = Object.keys(yearlySources) as BundledSource[]

if (!target || (target !== 'all' && !names.includes(target as BundledSource))) {
  console.error(`Usage: npm run data:update -- <${[...names, 'all'].join('|')}> [--dry-run]`)
  process.exit(1)
}

const sortedValues = (dataSet: DataSet) => ({
  ...dataSet,
  values: Object.fromEntries(Object.entries(dataSet.values).sort(([a], [b]) => a.localeCompare(b))),
})

const update = async (source: BundledSource) => {
  const { fetch, toLevel } = yearlySources[source]
  const old = getBundled(source)
  const next = await fetch()
  const { changed, added, removed, share } = diffLevels(old.values, next.values, toLevel)
  const withLevel = (iso3: string, values: DataSet['values']) => `${iso3} (${toLevel(values[iso3])})`

  console.log(`\n${source}: ${next.url}`)
  console.log(`  year ${old.year} → ${next.year}`)
  console.log(`  countries ${Object.keys(old.values).length} → ${Object.keys(next.values).length}`)
  console.log(`  level changes: ${changed.length} (${(share * 100).toFixed(1)}%)`)
  changed.forEach(({ iso3, from, to }) => console.log(`    ${iso3} ${from} → ${to}`))
  if (added.length) {
    console.log(`  added: ${added.map(iso3 => withLevel(iso3, next.values)).join(', ')}`)
  }
  if (removed.length) {
    console.log(`  removed: ${removed.map(iso3 => withLevel(iso3, old.values)).join(', ')}`)
  }

  if (dryRun) {
    console.log('  dry run, nothing written')
    return
  }

  // npm run starts in the repo root
  const file = `src/server/data/bundled/${source}.json`
  writeFileSync(file, `${JSON.stringify(sortedValues(next), null, 2)}\n`)
  console.log(`  wrote ${file}`)
}

const main = async () => {
  let failed = false
  for (const source of target === 'all' ? names : [target as BundledSource]) {
    try {
      await update(source)
    } catch (error) {
      console.error(`\n${source}: ${(error as Error).message}`)
      failed = true
    }
  }
  process.exit(failed ? 1 : 0)
}

void main()
