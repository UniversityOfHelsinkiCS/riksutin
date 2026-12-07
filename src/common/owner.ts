import type { EmployeeResponse } from '@routes/types'

export const OWNER_QUESTION_ID = '2'

export type OwnerAnswer = Omit<EmployeeResponse, 'employeeNumber'>

const isPlainObject = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const toOwnerAnswer = <T>(value: T): OwnerAnswer | T => {
  if (!isPlainObject(value)) {
    return value
  }
  const { username, firstName, lastName, email } = value
  return { username, firstName, lastName, email }
}

export const getOwnerUsername = (value: unknown): string | undefined =>
  isPlainObject(value) && typeof value.username === 'string' && value.username ? value.username : undefined

export const formatOwner = (value: unknown): string => {
  if (isPlainObject(value)) {
    return `${value.firstName} ${value.lastName} (${value.email})`
  }
  if (typeof value === 'string') {
    return value
  }
  return ''
}
