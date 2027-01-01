import type { ReportPeriod } from './types'

export const reportPeriods: Array<{ id: ReportPeriod; label: string; range: string }> = [
  { id: 'day', label: 'مبيعات اليوم', range: 'اليوم' },
  { id: 'week', label: 'مبيعات الأسبوع', range: 'هذا الأسبوع' },
  { id: 'month', label: 'مبيعات الشهر', range: 'هذا الشهر' },
  { id: 'year', label: 'مبيعات السنة', range: 'هذه السنة' },
]

export const paymentMethods = ['Cash', 'InstaPay', 'Wallet', 'Card'] as const
export const paymentLabel = (method: string) => paymentMethods.find(item => item.toLowerCase() === method.toLowerCase()) ?? method
export const money = (value: number) => `${value.toLocaleString('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`
