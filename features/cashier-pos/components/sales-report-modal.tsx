import { Printer, X } from 'lucide-react'
import type { ReportPeriod } from '../types'
import { reportPeriods } from '../constants'

export function SalesReportModal({ onClose, onSelect }: { onClose: () => void; onSelect: (period: ReportPeriod) => void }) {
  return (
    <div className="overlay sales-report-overlay" onClick={onClose}>
      <section className="sales-report-period-modal" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="sales-report-period-title" onClick={event => event.stopPropagation()}>
        <button className="modal-close" type="button" onClick={onClose} aria-label="إغلاق"><X /></button>
        <span className="eyebrow">TAJ MENNA / REPORTS</span>
        <h2 id="sales-report-period-title">طباعة تقرير المبيعات</h2>
        <p>اختر الفترة التي تريد طباعتها</p>
        <div className="sales-report-period-options">
          {reportPeriods.map(item => (
            <button type="button" key={item.id} onClick={() => onSelect(item.id)}>
              <span>{item.label}</span>
              <small>{item.range}</small>
              <Printer size={18} />
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
