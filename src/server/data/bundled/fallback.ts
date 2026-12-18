import { reportSourceIssueOnce } from '../../util/sentry'
import { sources } from '../sources'
import { getBundled, getLiveBundled, type BundledSource, type LiveBundled, type LiveBundledSource } from '.'

const reportBundled = (source: BundledSource | LiveBundledSource) =>
  reportSourceIssueOnce(
    `bundled-${source}`,
    source,
    `${sources[source].label}: nothing in Redis or Postgres, serving the bundled fallback`
  )

export const fromBundled = <S extends LiveBundledSource>(source: S): LiveBundled[S] => {
  reportBundled(source)
  return getLiveBundled(source)
}

export const dataSetFromBundled = (source: BundledSource) => {
  reportBundled(source)
  return getBundled(source)
}
