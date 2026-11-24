'use client'
import { ArrowRight, Check, Truck, RotateCcw } from 'lucide-react'
import { useLanguage } from '@/components/language-provider'

export default function DeliveryAndReturnsPage() {
  const { isArabic } = useLanguage()

  return (
    <main className="info-page min-h-screen bg-background text-foreground" dir={isArabic ? 'rtl' : 'ltr'}>
      {/* الهيدر العلوي */}
      <header className="info-header flex justify-between items-center px-6 py-4 border-b border-border">
        <a href="/" className="info-back font-bold text-lg"> / Taj Menna</a>
        <a href="/" className="text-link flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          {isArabic ? 'العودة للمتجر' : 'Back to shop'} <ArrowRight size={14} className={isArabic ? 'rotate-180' : ''} />
        </a>
      </header>

      {/* عنوان الصفحة الرئيسي */}
      <section className="info-hero text-center py-10 px-4">
        <span className="eyebrow text-xs uppercase tracking-widest text-muted-foreground font-semibold">
          DELIVERY & RETURNS
        </span>
        <h1 className="text-3xl font-extrabold mt-2 text-foreground">{isArabic ? 'الشحن، الاستبدال والاسترجاع' : 'Shipping, exchanges & returns'}</h1>
      </section>

      <div className="max-w-3xl mx-auto px-4 pb-16 space-y-8">
        
        {/* القسم الأول: سياسة الشحن والتوصيل */}
        <section id="shipping-delivery" className="policy-card bg-card border border-border rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4 text-primary">
            <Truck size={22} />
            <h2 className="text-xl font-bold text-foreground">{isArabic ? 'سياسة الشحن والتوصيل' : 'Shipping and delivery'}</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">
            {isArabic ? 'نحرص على توصيل طلباتكم في أسرع وقت وبأفضل كفاءة ممكنة لجميع المحافظات.' : 'We aim to deliver your orders promptly and reliably across Egypt.'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-muted/40 p-4 rounded-xl">
            <div>
              <span className="font-semibold block text-foreground">{isArabic ? 'مدة التوصيل:' : 'Estimated delivery time:'}</span>
              <span className="text-muted-foreground">{isArabic ? 'من 2 إلى 5 أيام عمل حسب المحافظة.' : '2–5 business days, depending on your governorate.'}</span>
            </div>
            <div>
              <span className="font-semibold block text-foreground">{isArabic ? 'رسوم الشحن:' : 'Shipping fees:'}</span>
              <span className="text-muted-foreground">{isArabic ? 'تُحسب تلقائياً عند إتمام الطلب بناءً على عنوانك.' : 'Calculated at checkout based on your delivery address.'}</span>
            </div>
          </div>
        </section>

        {/* القسم الثاني: سياسة الاستبدال والاسترجاع */}
        <section id="return-exchange" className="policy-card bg-card border border-border rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4 text-primary">
            <RotateCcw size={22} />
            <h2 className="text-xl font-bold text-foreground">{isArabic ? 'سياسة الاستبدال والاسترجاع' : 'Exchanges and returns'}</h2>
          </div>

          {/* صندوق المقدمة */}
          <div className="bg-muted/40 p-4 rounded-xl text-sm leading-relaxed mb-6 text-foreground/90">
            {isArabic ? 'نريدك أن تكون سعيدًا ومغتبطًا بمشترياتك، ونعتذر لك جدًا إذا لم تنل إعجابك. ولأي سبب كان يجعلك غير راضٍ عن المنتج، فيسعدنا جدًا تقديم خدمة الاستبدال أو الاسترجاع لجميع المنتجات المشتراة من طرفنا، وذلك بشرط استيفاء الشروط التالية:' : 'We want you to be happy with your purchase. If you are not satisfied, we can arrange an exchange or return for items purchased from us, subject to the following conditions:'}
          </div>

          <h3 className="font-bold text-base mb-4 text-foreground">{isArabic ? 'الشروط والأحكام:' : 'Terms and conditions:'}</h3>
          
          <ul className="space-y-5 text-sm leading-relaxed text-foreground">
            <li className="flex items-start gap-3">
              <span className="bg-primary/10 text-primary p-1 rounded-full mt-1 shrink-0">
                <Check size={16} />
              </span>
              <div>
                <strong className="font-bold text-foreground">{isArabic ? 'المعاينة الفورية:' : 'Inspect on delivery:'}</strong> {isArabic ? <>يمكنك معاينة وفحص المنتج في نفس اللحظة أثناء تواجد مندوب الشحن. ونقبل طلبات الاستبدال أو الاسترجاع <span className="underline font-semibold">في نفس اللحظة فقط</span>. وبمجرد مغادرة مندوب الشحن، لن نتمكن من قبول أي طلبات استبدال أو استرجاع.</> : <>You may inspect the item while the courier is present. Exchange and return requests are accepted at delivery only. After the courier leaves, we cannot accept a request.</>}
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="bg-primary/10 text-primary p-1 rounded-full mt-1 shrink-0">
                <Check size={16} />
              </span>
              <div>
                <strong className="font-bold text-foreground">{isArabic ? 'رسوم التوصيل:' : 'Delivery fees:'}</strong> {isArabic ? 'يلتزم العميل بدفع رسوم التوصيل (الشحن) في جميع الأحوال والظروف.' : 'Delivery fees are payable in all cases.'}
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="bg-primary/10 text-primary p-1 rounded-full mt-1 shrink-0">
                <Check size={16} />
              </span>
              <div>
                <strong className="font-bold text-foreground">{isArabic ? 'حالة المنتج:' : 'Item condition:'}</strong> {isArabic ? 'يجب أن تكون المنتجات المسترجعة في حالتها الأصلية، وبداخل غلافها الأصلي، ومع وجود كافة البطاقات والملصقات المرفقة بها.' : 'Returned items must be in their original condition and packaging, with all tags attached.'}
              </div>
            </li>
          </ul>
        </section>

      </div>
    </main>
  )
}
