import { Control, UseFormWatch, UseFormRegister } from 'react-hook-form'

import type {
  FormValues,
  Locales,
  Question,
  RiskData,
  RiskPartsData,
  TuhatData,
  User,
  ControlReport,
  EntryStateChange,
} from '@types'

import { FORM_DATA_KEY, TUHAT_DATA_STORAGE_KEY } from '@config'

export interface InputProps {
  control?: Control<any>
  watch?: UseFormWatch<any>
  register?: UseFormRegister<any>
  question?: Question
  children?: React.ReactNode
  language?: string
  questions?: Question[]
  isSubmitted?: boolean
  selectedCountry?: string
  defaultValue?: string
  setValue?: any
}

type SurveySave = typeof FORM_DATA_KEY
type TuhatDataSave = typeof TUHAT_DATA_STORAGE_KEY

export interface PersistForm {
  value: FormValues
  sessionStorageKey: SurveySave
}

export interface PersistTuhatData {
  value: TuhatData
  sessionStorageKey: TuhatDataSave
}

export interface Dimension {
  id: string
  label: string
  color: string
  title: Locales
  text: Locales
}

export interface Survey {
  id: number
  name: string
  title: Locales
  text: Locales
  Questions: Question[]
  createdAt?: Date
  updatedAt?: Date
}

export type Entry = {
  id: number
  surveyId: number
  userId: string
  ownerId?: string | null
  data: RiskData
  tuhatData?: TuhatData | null
  sessionToken: string
  reminderSent: boolean
  SurveyId: number
  UserId: string
  createdAt: string
  updatedAt?: string
  survey: Survey
  User: User
  testVersion: boolean
  language?: string | null
  state?: string | null
  controlReports?: ControlReport[]
  stateChanges?: EntryStateChange[]
}

export type SummaryEntry = {
  id: number
  createdAt: string
  state: string | null
  testVersion: boolean
  data: RiskPartsData & { answers: FormValues }
}
