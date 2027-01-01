import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { loadSalesReport, describeCashierError } from '../services'
import type { ReportPeriod, SalesReport } from '../types'

export function useSalesReport() {
  const [periodOpen, setPeriodOpen] = useState(false)
  const [reportLoading, setReportLoading] = useState(false)
  const [salesReport, setSalesReport] = useState<SalesReport | null>(null)

  useEffect(() => {
    if (!salesReport) return
    document.body.dataset.cashierSalesReport = 'true'
    document.documentElement.dataset.cashierSalesReport = 'true'
    return () => {
      delete document.body.dataset.cashierSalesReport
      delete document.documentElement.dataset.cashierSalesReport
    }
  }, [salesReport])

  const printSalesReport = async (period: ReportPeriod) => {
    setPeriodOpen(false)
    setReportLoading(true)
    try {
      const report = await loadSalesReport(period)
      setSalesReport(report)
      if (!report.orders.length) toast.info('لا توجد مبيعات في الفترة المحددة', { position: 'top-center' })
      else window.setTimeout(() => window.print(), 120)
    } catch (error) {
      console.error('[cashier-pos] Sales report fetch failed:', error)
      toast.error(`تعذر تحميل تقرير المبيعات: ${describeCashierError(error)}`, { position: 'top-center' })
    } finally {
      setReportLoading(false)
    }
  }

  return { periodOpen, setPeriodOpen, reportLoading, salesReport, setSalesReport, printSalesReport }
}
