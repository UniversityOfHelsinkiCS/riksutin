import type { RiskPartsData } from '@types'

import { highRiskControlCountries } from './countryLists'

export const getRiskParts = (data: RiskPartsData): string[] => {
  const parts: string[] = []

  const totalRisk = data?.risks?.find((r: any) => r.id === 'total')?.level
  if (totalRisk > 2) {
    parts.push('riskComponent:total')
  }

  const economicRisk = data?.risks?.find((r: any) => r.id === 'economic')?.level
  if (economicRisk === 3) {
    parts.push('riskComponent:economicRisk')
  }

  const ethicalRisk = data?.risks?.find((r: any) => r.id === 'ethical')?.level
  if (ethicalRisk >= 2) {
    parts.push('riskComponent:ethicalRisk')
  }

  const dualUseRisk = data?.risks?.find((r: any) => r.id?.includes('dualUse'))?.level
  if (dualUseRisk === 3) {
    parts.push('riskComponent:dualUseRisk')
  }

  const highGdprRisk = data.country?.some(c => c.gdpr === 3) ?? false
  if (highGdprRisk) {
    parts.push('riskComponent:gdprRisk')
  }

  const allCountries = [...(data.country ?? []), ...(data.multilateralCountries ?? [])]
  if (allCountries.some(c => highRiskControlCountries.includes(c.code))) {
    parts.push('riskComponent:highRiskCountry')
  }

  return parts
}
