import { reportSourceIssueOnce } from '../../util/sentry'
import { sources } from '../sources'
import { getLiveBundled, type LiveBundled, type LiveBundledSource } from '.'

export const fromBundled = <S extends LiveBundledSource>(source: S): LiveBundled[S] => {
  reportSourceIssueOnce(
    `bundled-${source}`,
    source,
    `${sources[source].label}: nothing in Redis or Postgres, serving the bundled fallback`
  )
  return getLiveBundled(source)
}
