/* eslint-disable no-alert */
import { Fragment, useState, type CSSProperties } from 'react'

import type { DataStatusRow } from '@routes/types'

import { useDataStatus, useRefreshDataMutation } from '../../hooks/useDataStatus'

type Props = {
  addMessage: (type: 'success' | 'error', text: string) => void
  buttonStyle: CSSProperties
}

const cellStyle = { borderBottom: '1px solid #ddd', padding: '12px 8px', textAlign: 'left' as const }

const SERVED_FROM: Record<DataStatusRow['servedFrom'], string> = {
  redis: 'Redis',
  db: 'Postgres',
  bundled: 'Bundled file',
  missing: 'Missing',
}

const STATUS_COLOR = { OK: '#155724', Error: '#721c24', Stale: '#856404' }

// refreshed together by the Per-country data button
const PER_COUNTRY = ['safetyLevel', 'universities']

// yearly datasets, then the lists, then the per-country sources
const group = (row: DataStatusRow) => {
  if (row.cachedCountries !== undefined) {
    return 2
  }
  return row.year === undefined ? 1 : 0
}

const statusOf = (row: DataStatusRow) => {
  if (row.lastError) {
    return 'Error'
  }
  return row.stale ? 'Stale' : 'OK'
}

const formatTime = (time?: string) => (time ? new Date(time).toLocaleString() : '–')

const Year = ({ row }: { row: DataStatusRow }) => {
  if (row.year === undefined) {
    return (
      <span style={{ color: '#666' }}>
        {row.cachedCountries === undefined ? 'Latest list from the API' : 'Latest per country from the API'}
      </span>
    )
  }
  const oldFallback = row.bundledYear !== undefined && row.bundledYear < row.year

  return (
    <>
      {row.year}
      {oldFallback && (
        <div style={{ fontSize: 12, color: '#888' }} title="Update it with npm run data:update">
          fallback file {row.bundledYear}
        </div>
      )}
    </>
  )
}

// for admins; the raw error and howToFix are for developers
const explain = (row: DataStatusRow) => {
  const kept = `The app keeps using ${row.year ? `the ${row.year} data` : 'the last good data'}, so nothing changes for users.`

  if (row.lastErrorKind === 'fetch') {
    return `The last refresh couldn't reach ${row.host}. ${kept} This is usually a short outage: try Refresh again later. If the next run fails too, the developers get an error report.`
  }
  if (row.lastErrorKind === 'guard') {
    return `The new data would change the risk level of far more countries than a normal yearly update, which usually means it was read wrong, so it wasn't used. ${kept} Ask a developer to check it. If they confirm the change is real, use Force refresh.`
  }
  if (row.lastError && row.cachedCountries !== undefined) {
    return `${row.host} returned results for far fewer countries than usual, which usually means its pages have changed. The values already stored are kept, so nothing changes for users. A developer needs to update the import. They have been sent an error report.`
  }
  if (row.lastError) {
    return `${row.host} answered, but its data didn't look right, so it wasn't used. ${kept} The source has probably changed its format, and a developer needs to update the import. They have been sent an error report.`
  }
  if (row.stale) {
    return `The data in use is from ${row.year}, older than expected. The source has probably published newer data at a new address. A developer needs to check this. They have been sent an error report.`
  }
  if (row.failedCodes?.length) {
    return `${row.failedCodes.length} countries couldn't be refreshed in the last run (${row.failedCodes.join(', ')}). Their previous values are kept. This is usually temporary; countries that fail twice in a row are reported to the developers.`
  }
  return null
}

const DataStatus = ({ addMessage, buttonStyle }: Props) => {
  const { dataStatus } = useDataStatus()
  const mutation = useRefreshDataMutation()
  const [running, setRunning] = useState<string | null>(null)

  const handleRefresh = async (row: DataStatusRow, force: boolean) => {
    const { label } = row
    const question = force
      ? `Force refresh ${label}? More than 25% of countries would change risk level, which usually means a parsing problem. Check the error first.`
      : `Refresh ${label} now?`
    if (!window.confirm(question)) {
      return
    }

    setRunning(row.name)
    try {
      const updated = await mutation.mutateAsync({ source: row.name, force })
      if (updated.lastError) {
        addMessage('error', `${label} refresh failed: ${updated.lastError}`)
      } else {
        addMessage('success', `${label} refreshed${updated.year ? `, year ${updated.year}` : ''}`)
      }
    } catch (error) {
      addMessage('error', `Error refreshing ${label}: ${error}`)
    } finally {
      setRunning(null)
    }
  }

  if (!dataStatus) {
    return null
  }

  return (
    <table data-testid="data-status-table" style={{ borderCollapse: 'collapse', width: '100%', fontSize: 14 }}>
      <thead>
        <tr>
          {['Source', 'Year', 'Last refresh', 'Served from', 'Status', ''].map(heading => (
            <th key={heading} style={cellStyle}>
              {heading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {[...dataStatus]
          .sort((a, b) => group(a) - group(b))
          .map(row => {
            const status = statusOf(row)
            const problem = explain(row)

            return (
              <Fragment key={row.name}>
                <tr>
                  <td style={{ ...cellStyle, fontWeight: 600 }}>{row.label}</td>
                  <td style={cellStyle}>
                    <Year row={row} />
                  </td>
                  <td
                    style={{ ...cellStyle, whiteSpace: 'nowrap' }}
                    title={`Last checked ${formatTime(row.lastCheckedAt)}`}
                  >
                    {formatTime(row.lastSuccessAt)}
                  </td>
                  <td style={cellStyle}>{SERVED_FROM[row.servedFrom]}</td>
                  <td style={cellStyle}>
                    <span style={{ color: STATUS_COLOR[status], fontWeight: 600 }}>{status}</span>
                    {row.cachedCountries !== undefined && (
                      <div style={{ fontSize: 12, color: '#888', whiteSpace: 'nowrap' }}>
                        {row.cachedCountries} of {row.totalCountries} countries
                      </div>
                    )}
                  </td>
                  <td style={{ ...cellStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {PER_COUNTRY.includes(row.name) ? (
                      <span style={{ color: '#666' }}>Refreshed by Per-country data below</span>
                    ) : (
                      <>
                        {row.lastErrorKind === 'guard' && (
                          <button
                            onClick={() => handleRefresh(row, true)}
                            disabled={running !== null}
                            style={{ ...buttonStyle, backgroundColor: '#dc3545', marginRight: 8 }}
                          >
                            Force refresh
                          </button>
                        )}
                        <button
                          onClick={() => handleRefresh(row, false)}
                          disabled={running !== null}
                          style={buttonStyle}
                        >
                          {running === row.name ? 'Refreshing…' : 'Refresh'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
                {problem && (
                  <tr>
                    <td colSpan={6} style={{ ...cellStyle, fontSize: 13, backgroundColor: '#fdf6f6' }}>
                      <div style={{ color: STATUS_COLOR.Error }}>{problem}</div>
                      <details style={{ marginTop: 6, color: '#444', wordBreak: 'break-word' }}>
                        <summary style={{ cursor: 'pointer' }}>Details for developers</summary>
                        {row.lastError && <p style={{ margin: '6px 0' }}>{row.lastError}</p>}
                        <p style={{ margin: '6px 0' }}>{row.howToFix}</p>
                      </details>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
      </tbody>
    </table>
  )
}

export default DataStatus
