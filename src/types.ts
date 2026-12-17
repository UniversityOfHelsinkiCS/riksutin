export type BaseCountry = {
  iso2Code: string
  name: string
}

export type Warning = {
  id: number
  country: string
  text: Locales
  expiry_date?: string | null
  createdAt: string
  updatedAt: string
}

export type NewWarning = {
  country: string
  text: Locales
  expiry_date?: string | null
}

export type ControlReportTemplateRisk =
  | 'riskComponent:total'
  | 'riskComponent:economicRisk'
  | 'riskComponent:ethicalRisk'
  | 'riskComponent:dualUseRisk'
  | 'riskComponent:gdprRisk'
  | 'riskComponent:highRiskCountry'

export type ControlReportTemplateLanguage = 'fi' | 'en'

export interface ControlReportTemplate {
  id: string
  name: string
  risks: ControlReportTemplateRisk[]
  language: ControlReportTemplateLanguage
  text: string
  createdAt: string
  updatedAt: string
}

export type NewControlReportTemplate = {
  name: string
  risks: ControlReportTemplateRisk[]
  language: ControlReportTemplateLanguage
  text: string
}

export type countryRiskData = {
  riskValues?: number[] | undefined | null
  totalCountryRiskLevel?: number | undefined | null
  rawTotalCountryRiskLevel?: number | undefined | null
}

export type CountryData = {
  countryRisk: countryRiskData
  academicFreedom?: number | undefined | null
  code: string
  name: string | undefined
  corruption: number | null
  stability: number | null
  hci: number | null
  safetyLevel: number | null
  universities: string[] | null
  sanctions: number
  gdpr: number | null
  createdAt?: string
  ruleOfLaw: number | null
}

export interface FacultyOrUnit {
  code: string
  name: Locales
}

type Participant = {
  role: {
    fi_FI: string
    en_GB: string
    sv_SE: string
    rolePureUri: string
  }
  username: string
  pureId: string
  firstName: string
  lastName: string
}

type Reference = {
  type: {
    fi_FI: string
    en_GB: string
    sv_SE: string
  }
}

export interface TuhatData {
  tuhatId: string
  references: Reference[]
  endDate: string
  name: {
    fi: string
    en: string
    sv: string
  }
  type: {
    fi: string
    en: string
    sv: string
  }
  faculty: string
  pureId: string
  managingOrganisationUnit: string
  startDate: string
  participants: Participant[]
}

export type ChoiceType = SingleChoiceType[] | MultipleChoiceType[]

export type SingleChoiceType = {
  id: string
  label: string
  title: Locales
  risk?: number
}

export type PossibleChoiceTypes =
  | 'singleChoice'
  | 'multipleChoice'
  | 'info'
  | 'text'
  | 'employeeSelect'
  | 'countrySelect'
  | 'organisationSelect'
  | 'universitySelect'
  | 'highRiskCountrySelect'
  | 'nonRiskCountrySelect'
  | 'noneditable'
  | 'multilateralInfo'

type Attributes = {
  multiline: boolean
  minRows: number
  inputProps: { maxLength: number }
}

export interface OptionData {
  type: PossibleChoiceTypes
  options: ChoiceType
  label?: Locales
  attributes?: Attributes
}

export interface OptionUpdates {
  title: Locales
  data?: Locales
}

export type MultipleChoiceType = SingleChoiceType & {
  data: Locales
}

export interface InfoType {
  id: string
  title: Locales
}

export type Locales = {
  fi?: string
  en?: string
  sv?: string
}

export interface User {
  id: string
  username: string
  firstName: string
  lastName: string
  email: string
  language: string
  isAdmin: boolean
  iamGroups: string[]
  newUser?: boolean
}

export interface Result {
  id: number
  surveyId: number
  optionLabel: string
  /**
   * **WARNING: CONFUSING NAMING**
   *
   * Stores the localized text to display when the corresponding option is selected.
   * _(Despite the name, this is not a boolean but a dictionary of translated strings. A better name would be `textWhenSelected`)._
   */
  isSelected: Locales
  data: Record<string, Locales>
  createdAt?: string
  updatedAt?: string
}

export interface Risk {
  id: string
  title: string
  level: number | null | undefined
  infoText?: string
}

export interface FormValues {
  [key: string]: any
  faculty: string
  selectOrganisation: string
}

export interface RiskData {
  answers: FormValues
  risks: Risk[]
  country: CountryData[]
  /**
   * **WARNING: CONFUSING NAMING**
   *
   * Stores snapshots of previous data.
   * _(Despite the name, this array contains the old/previous versions of the data. A better name would be `previousData`)._
   */
  updatedData?: {
    answers: FormValues
    risks: Risk[]
    country: CountryData[]
    multilateralCountries: CountryData[]
    createdAt?: string
  }[]
  multilateralCountries: CountryData[]
}

export type RiskPartsData = {
  risks: Pick<Risk, 'id' | 'level'>[]
  country: Pick<CountryData, 'code' | 'gdpr'>[]
  multilateralCountries?: Pick<CountryData, 'code'>[]
}

export interface Question {
  id: number
  surveyId: number
  parentId: number | null
  priority: number
  title: Locales
  shortTitle?: Locales
  text: Locales
  optionData: OptionData
  visibility: Visibility
  createdAt?: string
  updatedAt?: string
}

/** List of question selection id's that controls the visibility of a tool */
export type Visibility = {
  options?: string[]
}

export interface ControlReport {
  id: string
  entryId: number
  text: string
  createdBy: string
  adminOnly: boolean
  createdAt: string
  updatedAt: string
}

export interface EntryStateChange {
  id: string
  entryId: number
  fromState: string | null
  toState: string
  changedBy: string
  createdAt: string
}
