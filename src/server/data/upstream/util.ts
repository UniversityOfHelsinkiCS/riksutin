import { parse } from 'csv-parse/sync'

import { sources, type SourceName } from '../sources'

const PROBE_YEARS = 4

export const dataError = (source: SourceName, url: string, message: string) =>
  new Error(`${sources[source].label}: ${message} (${url})`)

export const yearUrl = (template: string, year: number) =>
  template.replace(/<year>/g, String(year)).replace(/<yy>/g, String(year).slice(2))

export const today = () => new Date().toISOString().slice(0, 10)

// null when the file is missing; WJP answers a missing year with its HTML page
export const fetchFile = async (source: SourceName, url: string, encoding = 'utf-8') => {
  let response: Response
  try {
    response = await fetch(url)
  } catch (error) {
    throw dataError(source, url, `fetch failed: ${(error as Error).message}`)
  }

  if (response.status === 404 || response.headers.get('content-type')?.includes('text/html')) {
    return null
  }
  if (!response.ok) {
    throw dataError(source, url, `HTTP ${response.status}`)
  }

  return new TextDecoder(encoding).decode(await response.arrayBuffer())
}

export const fetchNewestYear = async (source: SourceName, encoding?: string) => {
  const thisYear = new Date().getFullYear()
  const tried: string[] = []

  for (let year = thisYear; year > thisYear - PROBE_YEARS; year--) {
    const url = yearUrl(sources[source].url, year)
    const text = await fetchFile(source, url, encoding)
    if (text !== null) {
      return { year, url, text }
    }
    tried.push(url)
  }

  throw new Error(`${sources[source].label}: no file found for any year, tried ${tried.join(', ')}`)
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
