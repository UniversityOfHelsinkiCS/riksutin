import { useMutation, useQuery } from 'react-query'

import type { DataStatusRow } from '@routes/types'

import apiClient from '../util/apiClient'
import queryClient from '../util/queryClient'

const queryKey = 'dataStatus'

export const invalidateDataStatus = () => queryClient.invalidateQueries({ queryKey: [queryKey] })

export const useDataStatus = () => {
  const query = async (): Promise<DataStatusRow[]> => {
    const { data } = await apiClient.get('/countries/data/status')
    return data
  }
  const { data: dataStatus, ...rest } = useQuery(queryKey, query)
  return { dataStatus, ...rest }
}

export const useRefreshDataMutation = () =>
  useMutation(
    async ({ source, force }: { source: string; force: boolean }): Promise<DataStatusRow> => {
      const { data } = await apiClient.post(`/countries/data/${source}/refresh`, { force })
      return data
    },
    { onSuccess: invalidateDataStatus }
  )
