import { useMemo, useState, useEffect, useCallback, useRef } from 'react'
import {
  MRT_Row,
  MRT_PaginationState,
  MaterialReactTable,
  useMaterialReactTable,
  type MRT_ColumnDef,
  type MRT_Updater,
} from 'material-react-table'
import { Box, Button, Chip, IconButton, Tooltip, Typography } from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'
import FileDownloadIcon from '@mui/icons-material/FileDownload'
import { utils, writeFile } from 'xlsx'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { enqueueSnackbar } from 'notistack'
import { useTranslation } from 'react-i18next'
import { useEntries } from '../../../hooks/useEntry'
import useQuestions from '../../../hooks/useQuestions'
import useDeleteEntryMutation from '../../../hooks/useDeleteEntryMutation'
import useLoggedInUser from '../../../hooks/useLoggedInUser'
import styles from '../../../styles'
import useFaculties from '../../../hooks/useFaculties'
import { extraOrganisations } from '@common/organisations'
import createTableData from './utils'
import { getEntryStateColor, getEntryStateLabel, getEntryStateSx } from '@common/entryStates'
import { getRiskParts } from '@common/getRiskParts'
import { OWNER_QUESTION_ID } from '@common/owner'

import type { SummaryEntry } from '@client/types'
import type { TableValues } from './utils'

const { riskColors } = styles

type TableProps = {
  tableValues: TableValues[]
  questionTitles: TableValues
  isOutdated: any
  entries: SummaryEntry[]
}

const riskColumns = ['total', 'economic', 'countryRisk', 'ethical', 'dualUse', 'gdpr']

const Table = ({ tableValues, questionTitles, isOutdated, entries }: TableProps) => {
  const deleteMutation = useDeleteEntryMutation()
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()

  const additionalColumnNames = useMemo<TableValues>(
    () => ({
      id: 'ID',
      date: t('admin:summaryDate') ?? undefined,
      total: t('admin:summaryTotalRisk') ?? undefined,
      economic: t('admin:summaryEconomicRisk') ?? undefined,
      countryRisk: t('admin:summaryCountryRisk') ?? undefined,
      ethical: t('admin:summaryEthicalRisk') ?? undefined,
      dualUse: t('admin:summaryDualUseRisk') ?? undefined,
      gdpr: t('admin:summaryGdprRisk') ?? undefined,
      faculty: t('admin:summaryFaculty') ?? undefined,
      unit: t('admin:summaryUnit') ?? undefined,
    }),
    [t]
  )

  // Use ref to track if this is the first render
  const isFirstRender = useRef(true)

  // Initialize pagination from URL only on first render
  const [pagination, setPagination] = useState<MRT_PaginationState>(() => ({
    pageIndex: parseInt(searchParams.get('page') ?? '0', 10),
    pageSize: parseInt(searchParams.get('pageSize') ?? '15', 10),
  }))

  // Handle pagination change from the table
  const handlePaginationChange = useCallback((updaterOrValue: MRT_Updater<MRT_PaginationState>) => {
    setPagination(prev => {
      const newValue = typeof updaterOrValue === 'function' ? updaterOrValue(prev) : updaterOrValue
      return newValue
    })
  }, [])

  // Update URL when pagination changes (without triggering React Router re-render)
  useEffect(() => {
    // Skip URL update on first render since it's already in sync
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    const newUrl = new URL(window.location.href)
    newUrl.searchParams.set('page', pagination.pageIndex.toString())
    newUrl.searchParams.set('pageSize', pagination.pageSize.toString())
    window.history.replaceState({}, '', newUrl.toString())
  }, [pagination.pageIndex, pagination.pageSize])

  // Create stable references for row-level functions
  const entriesRef = useRef(entries)
  entriesRef.current = entries

  const isTestVersion = useCallback((id: string) => {
    return entriesRef.current.find(e => e.id === Number(id))?.testVersion ?? false
  }, [])

  const getEntryState = useCallback((id: string): string | null => {
    return entriesRef.current.find(e => e.id === Number(id))?.state ?? null
  }, [])

  const columns = useMemo<MRT_ColumnDef<TableValues>[]>(() => {
    const outdatedWarning = { paddingRight: 10, color: 'red', fontSize: 'x-large' }
    return tableValues.length
      ? Object.keys(tableValues[0]).map(columnId => ({
          header: questionTitles[columnId] ?? additionalColumnNames[columnId] ?? columnId,
          accessorKey: columnId,
          id: columnId,
          size: riskColumns.includes(columnId) ? 40 : undefined,
          muiTableHeadCellProps: {
            sx: {
              height: '140px',
              verticalAlign: 'bottom',
              ...(riskColumns.includes(columnId)
                ? {
                    position: 'relative',
                    '& .Mui-TableHeadCell-Content': {
                      position: 'static',
                      justifyContent: 'center',
                    },
                    '& .Mui-TableHeadCell-Content-Wrapper': {
                      position: 'absolute',
                      bottom: '50px',
                      left: '10px',
                      transform: 'rotate(-45deg)',
                      transformOrigin: 'left bottom',
                      whiteSpace: 'nowrap',
                    },
                  }
                : undefined),
            },
          },
          Cell: ({ cell, row }) => (
            <Box
              component="span"
              sx={() => ({
                ...(riskColumns.includes(columnId) && {
                  backgroundColor: riskColors[cell.getValue<number>()] ?? riskColors[3],
                  borderRadius: '0.25rem',
                  fontWeight: 'bold',
                  p: '0.75rem',
                }),
              })}
            >
              {columnId === '3' ? (
                <Box>
                  {isOutdated(row.getValue('id')) && <span style={outdatedWarning}>!</span>}
                  <Tooltip title={cell.getValue<string>() || ''} placement="top">
                    <Box
                      sx={{
                        display: '-webkit-box',
                        WebkitLineClamp: 4,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        wordBreak: 'break-word',
                      }}
                    >
                      <Link to={`/admin/entry/${row.getValue('id')}`}>{cell.getValue<string>()}</Link>
                    </Box>
                  </Tooltip>
                  {(() => {
                    const state = getEntryState(row.getValue('id'))
                    if (!state) {
                      return null
                    }
                    const entry = entriesRef.current.find(e => e.id === Number(row.getValue('id')))
                    const parts = entry ? getRiskParts(entry.data) : []
                    const tooltipTitle = parts.map(p => t(p)).join('\n')
                    return (
                      <Tooltip title={<span style={{ whiteSpace: 'pre-line' }}>{tooltipTitle}</span>} placement="top">
                        <Box component="div" sx={{ marginTop: '4px' }}>
                          <Chip
                            data-testid="entry-state-chip"
                            label={t(getEntryStateLabel(state))}
                            color={getEntryStateColor(state)}
                            size="small"
                            sx={getEntryStateSx(state)}
                          />
                        </Box>
                      </Tooltip>
                    )
                  })()}
                  {isTestVersion(row.getValue('id')) && (
                    <Box
                      component="div"
                      sx={{ color: 'red', fontWeight: 'bold', fontSize: '0.75rem', marginTop: '4px' }}
                    >
                      TEST VERSION
                    </Box>
                  )}
                </Box>
              ) : columnId === 'date' ? (
                new Date(cell.getValue<string>()).toLocaleDateString('fi-FI')
              ) : (
                cell.getValue<number>()
              )}
            </Box>
          ),
        }))
      : []
  }, [tableValues, questionTitles, additionalColumnNames, isOutdated, isTestVersion, getEntryState, t])

  const columnIds = Object.keys(tableValues[0] || {})

  const desiredOrder = [
    '3',
    'faculty',
    'unit',
    'date',
    'total',
    'economic',
    'countryRisk',
    'ethical',
    'dualUse',
    'gdpr',
    '1',
    OWNER_QUESTION_ID,
  ]

  const [columnOrder, setColumnOrder] = useState([
    ...desiredOrder,
    ...columnIds.filter(id => !desiredOrder.includes(id)),
  ])

  const initialColumnVisibility = Object.fromEntries(columnIds.map(id => [id, desiredOrder.includes(id)]))

  const handleDeleteRiskAssessment = (row: MRT_Row<TableValues>) => {
    // eslint-disable-next-line no-alert
    if (!window.confirm('Haluatko poistaa valitun riskiarvion?')) {
      return
    }

    try {
      deleteMutation.mutate(row.original.id!.toString())
      enqueueSnackbar('Riskiarvio poistettu', { variant: 'success' })
    } catch (error: any) {
      enqueueSnackbar(error.message, { variant: 'error' })
    }
  }

  const handleExportRows = (rows: MRT_Row<TableValues>[]) => {
    const date = new Date()
    const timeStamp = `${date.getDate()}${
      date.getMonth() + 1
    }${date.getFullYear()}_${date.getHours()}${date.getMinutes()}${date.getSeconds()}`
    const fileName = `risk_i_summary_${timeStamp}.xlsx`

    const exportKeys = Object.keys(rows[0]?.original || {}).filter(k => questionTitles[k] !== '')
    const sheetData = [
      exportKeys.map(k => questionTitles[k] ?? additionalColumnNames[k] ?? k),
      ...rows.map(r => exportKeys.map(k => r.original[k])),
    ]
    const worksheet = utils.aoa_to_sheet(sheetData)
    const workbook = utils.book_new()
    utils.book_append_sheet(workbook, worksheet, 'Riskiarviot')
    writeFile(workbook, fileName, { compression: true })
  }

  const tableInstance = useMaterialReactTable({
    columns,
    data: tableValues,
    enableColumnOrdering: true,
    enableGlobalFilter: false,
    enableRowActions: true,
    enablePagination: true,
    autoResetPageIndex: false,
    muiTableBodyRowProps: ({ row }) => ({
      hover: false,
      sx: {
        backgroundColor: isTestVersion(row.original.id) ? '#fffef5' : 'inherit',
      },
    }),
    muiTableBodyCellProps: {
      sx: {
        border: '1px solid rgba(81, 81, 81, .5)',
      },
    },
    muiTablePaperProps: {
      sx: {
        border: '1px solid rgba(81, 81, 81, .2)',
      },
    },
    initialState: {
      columnVisibility: { id: false, ...initialColumnVisibility },
      showColumnFilters: true,
    },
    renderRowActions: ({ row }) => (
      <IconButton onClick={() => handleDeleteRiskAssessment(row)}>
        <DeleteIcon color="error" />
      </IconButton>
    ),
    displayColumnDefOptions: {
      'mrt-row-actions': {
        header: '',
      },
    },
    state: {
      columnOrder,
      pagination,
    },
    onColumnOrderChange: setColumnOrder,
    onPaginationChange: handlePaginationChange,
    renderTopToolbarCustomActions: ({ table }) => (
      <Box
        sx={{
          display: 'flex',
          gap: '16px',
          padding: '8px',
          flexWrap: 'wrap',
        }}
      >
        <Button
          disabled={table.getPrePaginationRowModel().rows.length === 0}
          onClick={() => handleExportRows(table.getPrePaginationRowModel().rows)}
          startIcon={<FileDownloadIcon />}
          variant="outlined"
        >
          Luo XLSX-tiedosto
        </Button>
      </Box>
    ),
  })

  return <MaterialReactTable table={tableInstance} />
}

const Summary = () => {
  const { entries } = useEntries()
  const { questions } = useQuestions(1)
  const { faculties, isLoading: facultiesLoading } = useFaculties()
  const { user } = useLoggedInUser()
  const navigate = useNavigate()

  const organisations = useMemo(() => (faculties ? faculties.concat(extraOrganisations) : []), [faculties])

  const entriesWithData = useMemo(
    () => (entries ?? []).filter(entry => entry.data.answers && entry.data.country && entry.data.risks),
    [entries]
  )

  const tableData = useMemo(
    () => (questions && entriesWithData.length > 0 ? createTableData(entriesWithData, questions, organisations) : []),
    [entriesWithData, questions, organisations]
  )

  const questionTitles = useMemo(() => {
    if (!questions) {
      return {}
    }
    const headerTitle = q => {
      if (q.shortTitle.fi) {
        return q.shortTitle.fi
      }
      return q.title.fi ?? q.title.fi
    }
    return Object.fromEntries(questions.map(q => [q.id.toString(), headerTitle(q)]))
  }, [questions])

  const isOutdated = useMemo(() => {
    return (id: any) => {
      const entryData = entries?.find(e => e.id === Number(id))?.data
      if (!entryData) {
        return false
      }
      const { answers, multilateralCountries } = entryData
      const hyMultilateral = answers['9'] === 'coordinator' && answers['4'] === 'multilateral'
      return hyMultilateral && !multilateralCountries
    }
  }, [entries])

  const isToskaUser = user?.iamGroups?.includes('grp-toska')

  if (!questions || !entries || facultiesLoading || !faculties) {
    return null
  }

  if (entriesWithData.length === 0) {
    return (
      <Box sx={{ m: 3 }}>
        <Typography variant="h6" sx={{ my: 4, pl: 1 }}>
          Ei täytettyjä kyselyitä
        </Typography>
      </Box>
    )
  }

  return (
    <>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', m: 4 }}>
        <Typography variant="h5">Kaikki valmiit riskiarviot</Typography>
        {isToskaUser && (
          <Button variant="outlined" onClick={() => navigate('/admin/debug')}>
            Debug View
          </Button>
        )}
      </Box>
      <Box
        sx={{
          width: '100%',
          px: 8,
        }}
      >
        <Table
          tableValues={tableData}
          questionTitles={questionTitles}
          isOutdated={isOutdated}
          entries={entriesWithData}
        />
      </Box>
    </>
  )
}

export default Summary
