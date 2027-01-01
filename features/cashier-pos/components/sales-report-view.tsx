import { Printer } from 'lucide-react'
import { money, paymentLabel, paymentMethods, reportPeriods } from '../constants'
import type { SalesReport, SalesReportOrder } from '../types'

export function SalesReportView({ report, onClose }: { report: SalesReport; onClose: () => void }) {
  const printReport = () => window.print()
  const period = reportPeriods.find(item => item.id === report.period)?.label ?? ''
  const cancelledStatuses = ['cancelled', 'canceled', 'void', 'voided']
  const isCancelledOrder = (order: SalesReportOrder) => cancelledStatuses.includes(String(order.status ?? '').toLowerCase())
  const grossSalesCents = report.orders.reduce((sum, order) =>
    !isCancelledOrder(order) || order.returns.length
      ? sum + Math.round(Number(order.total_amount || 0) * 100)
      : sum, 0)
  const grossSales = grossSalesCents / 100
  const netSalesCents = report.orders.reduce((sum, order) => {
    if (isCancelledOrder(order)) return sum
    const orderReturnsCents = order.returns.reduce((returns, item) => returns + Math.round(item.refundAmount * 100), 0)
    return sum + Math.max(0, Math.round(Number(order.total_amount || 0) * 100) - orderReturnsCents)
  }, 0)
  const netSales = netSalesCents / 100
  const reportStatusLabel = (order: SalesReportOrder) => {
    const status = String(order.status ?? '').toLowerCase()
    if (order.returns.length && isCancelledOrder(order)) return 'ملغي / مرتجع بالكامل'
    if (order.returns.length || status === 'partially returned') return 'مرتجع جزئياً'
    if (status === 'cancelled' || status === 'canceled') return 'ملغي'
    if (status === 'void' || status === 'voided') return 'ملغي / غير نشط'
    return order.status || '—'
  }
  const paymentTotals = report.orders.filter(order => !isCancelledOrder(order) || order.returns.length).reduce<Record<string, { count: number; total: number }>>((result, order) => {
    const method = paymentLabel(order.payment_method || 'غير محدد')
    result[method] = result[method] || { count: 0, total: 0 }
    result[method].count++
    result[method].total += Number(order.total_amount || 0)
    return result
  }, {})
  const payments = [
    ...paymentMethods.map(method => [method, paymentTotals[method] ?? { count: 0, total: 0 }] as const),
    ...Object.entries(paymentTotals).filter(([method]) => !paymentMethods.some(knownMethod => knownMethod === method)),
  ]
  const dateOptions: Intl.DateTimeFormatOptions = { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' }

  return (
    <div className="overlay sales-report-overlay sales-report-result-overlay">
      <article className="sales-report-print" dir="rtl">
        <header>
          <div>
            <span className="eyebrow">TAJ MENNA / SALES REPORT</span>
            <h1>تاج مننا / Taj Menna</h1>
            <p>تقرير المبيعات — {period}</p>
          </div>
          <div className="sales-report-actions">
            <button className="dark-button sales-report-print-action" type="button" onClick={printReport}><Printer size={16} /> طباعة التقرير</button>
            <button className="light-button sales-report-close" type="button" onClick={onClose}>إغلاق</button>
          </div>
        </header>
        <div className="sales-report-meta">
          <span>الفترة: {report.start.toLocaleString('ar-EG', dateOptions)} — {new Date(report.end.getTime() - 1).toLocaleString('ar-EG', dateOptions)}</span>
          <span>وقت الطباعة: {report.printedAt.toLocaleString('ar-EG', dateOptions)}</span>
        </div>
        <div className="sales-report-summary">
          <div><small>عدد الطلبات</small><strong>{report.orders.length}</strong></div>
          <div><small>إجمالي المبيعات المسجلة</small><strong>{money(grossSales)}</strong></div>
          <div><small>إجمالي المرتجعات</small><strong>{money(report.returnedTotal)}</strong></div>
          <div><small>الملغي / غير النشط</small><strong>{money(report.cancelledTotal)}</strong></div>
          <div><small>صافي المبيعات النشطة بعد المرتجعات</small><strong>{money(netSales)}</strong></div>
        </div>
        <h2>طرق الدفع</h2>
        <table className="sales-report-payment-table">
          <thead><tr><th>الطريقة</th><th>عدد الطلبات</th><th>الإجمالي</th></tr></thead>
          <tbody>{payments.map(([method, value]) => <tr key={method}><td data-label="الطريقة">{method}</td><td data-label="عدد الطلبات">{value.count}</td><td data-label="الإجمالي">{money(value.total)}</td></tr>)}</tbody>
        </table>
        <h2>الطلبات المشمولة</h2>
        <table className="sales-report-orders-table">
          <thead><tr><th>رقم الطلب</th><th>التاريخ والوقت</th><th>طريقة الدفع</th><th>الإجمالي</th><th>الحالة</th><th>المرتجعات</th></tr></thead>
          <tbody>
            {report.orders.length ? report.orders.map(order => (
              <tr key={order.id}>
                <td data-label="رقم الطلب">{order.receipt_number || order.order_number || order.id}</td>
                <td data-label="التاريخ والوقت">{new Date(order.created_at).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' })}</td>
                <td data-label="طريقة الدفع">{paymentLabel(order.payment_method)}</td>
                <td data-label="الإجمالي">{money(Number(order.total_amount || 0))}</td>
                <td data-label="الحالة">{reportStatusLabel(order)}</td>
                <td data-label="المرتجعات">
                  {order.returns.length
                    ? <div className="sales-report-return-list">{order.returns.map(item => (
                      <span className="sales-report-return-badge" key={item.id}>
                        <strong>مرتجع</strong>
                        <small>{item.returnNumber} · {money(item.refundAmount)}</small>
                        <small>{item.quantity} قطعة · {item.itemCount} صنف</small>
                      </span>
                    ))}</div>
                    : '—'}
                </td>
              </tr>
            )) : <tr><td data-label="الحالة" colSpan={6}>لا توجد مبيعات في هذه الفترة</td></tr>}
          </tbody>
        </table>
        <footer>تقرير مُنشأ من نظام الكاشير — Taj Menna</footer>
      </article>
    </div>
  )
}
