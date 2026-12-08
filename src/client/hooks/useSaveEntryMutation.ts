import { useMutation } from 'react-query'
import { useTranslation } from 'react-i18next'

import { Entry } from '@dbmodels'
import type { FormValues, TuhatData } from '@types'

import apiClient from '../util/apiClient'

export const useSaveEntryMutation = (surveyId: number | undefined) => {
  const { i18n } = useTranslation()

  const mutationFn = async (data: { formData: FormValues; tuhatData: TuhatData | object; testVersion: boolean }) => {
    const res = await apiClient.post(`/entries/${surveyId}`, {
      data: data.formData,
      tuhatData: data.tuhatData,
      testVersion: data.testVersion,
      language: i18n.language,
    })

    return res.data as Entry
  }

  const mutation = useMutation(mutationFn)

  return mutation
}

export const useUpdateEntryRisks = () => {
  const mutationFn = async (entryId: string) => {
    await apiClient.get(`/entries/${entryId}/update`)
  }
  const mutation = useMutation(mutationFn)

  return mutation
}

export const useUpdateEntryMutation = (entryId: string | undefined) => {
  const mutationFn = async (data: { formData: FormValues; tuhatData: TuhatData | object; testVersion: boolean }) => {
    const res = await apiClient.put(`/entries/${entryId}`, {
      data: data.formData,
      tuhatData: data.tuhatData,
      testVersion: data.testVersion,
    })

    return res.data as Entry
  }

  const mutation = useMutation(mutationFn)

  return mutation
}
