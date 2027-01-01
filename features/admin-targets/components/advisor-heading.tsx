import { Target } from 'lucide-react'

export function AdvisorHeading({ isArabic, text }: { isArabic: boolean; text: (english: string, arabic: string) => string }) {
  return (
    <div className="growth-heading">
      <div>
        <span className="eyebrow">{text('GROWTH / SALES ADVISOR', 'النمو / مستشار المبيعات')}</span>
        <h2>{text('Set a sales target', 'تحديد هدف مبيعات')}</h2>
        <p>
          {isArabic
            ? 'تتبّعي وتيرة الإيرادات مقابل الطلبات الصحيحة واحصلي على توصيات مبنية على نشاط المتجر.'
            : 'Track revenue pace against valid orders and get recommendations grounded in store activity.'}
        </p>
      </div>
      <Target size={24} />
    </div>
  )
}
