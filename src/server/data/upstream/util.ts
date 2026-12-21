import { parse } from 'csv-parse/sync'

import { sources, type SourceName } from '../sources'

const PROBE_YEARS = 4
const RETRY_DELAY_MS = 5000

export const dataError = (source: SourceName, url: string, message: string) =>
  new Error(`${sources[source].label}: ${message} (${url})`)

// the source couldn't be reached, as opposed to bad data
export class FetchError extends Error {}

const fetchError = (source: SourceName, url: string, message: string) =>
  new FetchError(`${sources[source].label}: ${message} (${url})`)

export const yearUrl = (template: string, year: number) =>
  template.replace(/<year>/g, String(year)).replace(/<yy>/g, String(year).slice(2))

export const today = () => new Date().toISOString().slice(0, 10)

// fetch hides the reason, e.g. ENOTFOUND, in its cause
const reason = (error: Error & { cause?: { code?: string; message?: string } }) =>
  error.cause?.code ?? error.cause?.message ?? error.message

const attempt = async (source: SourceName, url: string) => {
  try {
    return await fetch(url)
  } catch (error) {
    throw fetchError(source, url, `could not connect (${reason(error as Error)})`)
  }
}

const isTransient = (status: number) => status === 429 || status >= 500

// one retry, so a short network blip doesn't fail the run
const send = async (source: SourceName, url: string) => {
  const first = await attempt(source, url).catch(() => null)
  if (first && !isTransient(first.status)) {
    return first
  }
  await first?.body?.cancel()
  await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS))
  return attempt(source, url)
}

export const fetchOk = async (source: SourceName, url: string) => {
  const response = await send(source, url)
  if (!response.ok) {
    throw fetchError(source, url, `HTTP ${response.status}`)
  }
  return response
}

// null when the file is missing; WJP answers a missing year with its HTML page
export const fetchFile = async (source: SourceName, url: string, encoding = 'utf-8') => {
  const response = await send(source, url)
  if (response.status === 404 || response.headers.get('content-type')?.includes('text/html')) {
    return null
  }
  if (!response.ok) {
    throw fetchError(source, url, `HTTP ${response.status}`)
  }

  return new TextDecoder(encoding).decode(await response.arrayBuffer())
}

// newest first
export const probeYears = () => {
  const thisYear = new Date().getFullYear()
  return Array.from({ length: PROBE_YEARS }, (_, i) => thisYear - i)
}

export const notFoundError = (source: SourceName, tried: string[]) =>
  new FetchError(`${sources[source].label}: no file found for any year, tried ${tried.join(', ')}`)

export const fetchNewestYear = async (source: SourceName, encoding?: string) => {
  const tried: string[] = []

  for (const year of probeYears()) {
    const url = yearUrl(sources[source].url, year)
    const text = await fetchFile(source, url, encoding)
    if (text !== null) {
      return { year, url, text }
    }
    tried.push(url)
  }

  throw notFoundError(source, tried)
}

const parseCsv = (source: SourceName, url: string, text: string, columns: boolean) => {
  try {
    return parse(text, { columns, bom: true, skip_empty_lines: true, trim: true })
  } catch (error) {
    throw dataError(source, url, `CSV parse failed: ${(error as Error).message}`)
  }
}

export const parseRecords = (source: SourceName, url: string, text: string) =>
  parseCsv(source, url, text, true) as Record<string, string>[]

export const parseRows = (source: SourceName, url: string, text: string) =>
  parseCsv(source, url, text, false) as string[][]

export const isIso3 = (code: string) => /^[A-Z]{3}$/.test(code)
