import { Fragment, useState } from 'react'

import { handMaintainedLists } from '@common/countryLists'

const cellStyle = { borderBottom: '1px solid #ddd', padding: '12px 8px', textAlign: 'left' as const }

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

// JG is the World Bank's code for the Channel Islands, not an ISO code
const countryName = (code: string) => (code === 'JG' ? 'Channel Islands' : (regionNames.of(code) ?? code))

const countryList = (codes: string[]) =>
  codes
    .map(code => `${countryName(code)} (${code})`)
    .sort((a, b) => a.localeCompare(b))
    .join(', ')

const HandMaintainedLists = () => {
  const [open, setOpen] = useState<string[]>([])

  const toggle = (name: string) =>
    setOpen(previous => (previous.includes(name) ? previous.filter(n => n !== name) : [...previous, name]))

  return (
    <>
      <h4 style={{ margin: '32px 0 4px' }}>Hand-maintained lists</h4>
      <div style={{ margin: '0 0 8px', fontSize: 14, color: '#666' }}>
        <p style={{ margin: '0 0 4px' }}>
          Nothing refreshes these lists. Check each one against its source now and then. All of them are in{' '}
          <code>src/common/countryLists.ts</code>. To update a list:
        </p>
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          <li>Open the source and compare it with the countries in the list (click the count).</li>
          <li>Change the list&apos;s codes in the file if needed.</li>
          <li>
            Set its <code>lastChecked</code> to the date you checked, even if nothing changed. – means not checked yet.
          </li>
          <li>The change goes live with the next release.</li>
        </ol>
      </div>
      <table data-testid="hand-maintained-lists" style={{ borderCollapse: 'collapse', width: '100%', fontSize: 14 }}>
        <thead>
          <tr>
            {['List', 'Used for', 'Countries', 'Source', 'Last checked'].map(heading => (
              <th key={heading} style={cellStyle}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {handMaintainedLists.map(list => {
            const isOpen = open.includes(list.name)
            return (
              <Fragment key={list.name}>
                <tr>
                  <td style={cellStyle}>
                    <div style={{ fontWeight: 600 }}>{list.label}</div>
                    <code style={{ fontSize: 12, color: '#666' }}>{list.name}</code>
                  </td>
                  <td style={{ ...cellStyle, color: '#444' }}>{list.usedFor}</td>
                  <td style={cellStyle}>
                    <button
                      onClick={() => toggle(list.name)}
                      aria-expanded={isOpen}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: '#0d6efd',
                        cursor: 'pointer',
                        fontSize: 14,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {list.codes.length} {isOpen ? '▾' : '▸'}
                    </button>
                  </td>
                  <td style={cellStyle}>
                    {list.sourceUrl ? (
                      <a href={list.sourceUrl} target="_blank" rel="noreferrer">
                        {list.source}
                      </a>
                    ) : (
                      list.source
                    )}
                  </td>
                  <td style={{ ...cellStyle, whiteSpace: 'nowrap' }}>{list.lastChecked ?? '–'}</td>
                </tr>
                {isOpen && (
                  <tr>
                    <td colSpan={5} style={{ ...cellStyle, background: '#f8f9fa', color: '#444', lineHeight: 1.6 }}>
                      {countryList(list.codes)}
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

export default HandMaintainedLists
