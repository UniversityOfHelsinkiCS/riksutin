/* eslint-disable no-console */
import { writeFileSync } from 'node:fs'

import type { DataSet } from '@server/types'

import { getBundled, getLiveBundled, type BundledSource, type LiveBundledSource } from '../src/server/data/bundled'
import { diffLevels } from '../src/server/data/levelDiff'
import { liveSources, yearlySources } from '../src/server/data/upstream'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const target = args.find(arg => !arg.startsWith('--'))
const yearlyNames = Object.keys(yearlySources) as BundledSource[]
const liveNames = Object.keys(liveSources) as LiveBundledSource[]
const names: string[] = [...yearlyNames, ...liveNames]

if (!target || (target !== 'all' && !names.includes(target))) {
  console.error(`Usage: npm run data:update -- <${[...names, 'all'].join('|')}> [--dry-run]`)
  process.exit(1)
}

const sortedKeys = (values: Record<string, number>) =>
  Object.fromEntries(Object.entries(values).sort(([a], [b]) => a.localeCompare(b)))

const write = (source: string, data: unknown) => {
  if (dryRun) {
    console.log('  dry run, nothing written')
    return
  }

  // npm run starts in the repo root
  const file = `src/server/data/bundled/${source}.json`
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
  console.log(`  wrote ${file}`)
}

const updateYearly = async (source: BundledSource) => {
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

  write(source, { ...next, values: sortedKeys(next.values) })
}

// countries and sanctions have no levels, governance gets level diffs with its refresh pipeline
const updateLive = async (source: LiveBundledSource) => {
  const { fetch, codes } = liveSources[source]
  const data = await fetch()
  const oldCodes = codes(getLiveBundled(source))
  const newCodes = codes(data)
  const added = newCodes.filter(code => !oldCodes.includes(code)).sort()
  const removed = oldCodes.filter(code => !newCodes.includes(code)).sort()

  console.log(`\n${source}`)
  console.log(
    `  ${source === 'sanctions' ? 'sanctioned countries' : 'countries'} ${oldCodes.length} → ${newCodes.length}`
  )
  if (added.length) {
    console.log(`  added: ${added.join(', ')}`)
  }
  if (removed.length) {
    console.log(`  removed: ${removed.join(', ')}`)
  }

  write(source, Array.isArray(data) ? data : sortedKeys(data as Record<string, number>))
}

const main = async () => {
  let failed = false
  for (const source of target === 'all' ? names : [target as string]) {
    try {
      if (yearlyNames.includes(source as BundledSource)) {
        await updateYearly(source as BundledSource)
      } else {
        await updateLive(source as LiveBundledSource)
      }
    } catch (error) {
      console.error(`\n${source}: ${(error as Error).message}`)
      failed = true
    }
  }
  process.exit(failed ? 1 : 0)
}

void main()
