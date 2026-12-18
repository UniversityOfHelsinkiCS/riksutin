export interface GenericError {
  error: string
}
export type CanError<T, E = GenericError> = T | E

/**
 * NOTE: username in this case is the AD-identifier
 */
export type EmployeeResponse = {
  employeeNumber: string
  username: string
  firstName: string
  lastName: string
  email: string
}

export type DataStatusRow = {
  name: string
  label: string
  host: string
  kind: 'yearly' | 'live'
  year?: number
  fetchedAt?: string
  bundledYear?: number
  // per-country sources
  cachedCountries?: number
  totalCountries?: number
  servedFrom: 'redis' | 'db' | 'bundled' | 'missing'
  lastCheckedAt?: string
  lastSuccessAt?: string
  lastError?: string
  lastErrorKind?: 'fetch' | 'data' | 'guard'
  failedCodes?: string[]
  stale: boolean
  howToFix: string
}
