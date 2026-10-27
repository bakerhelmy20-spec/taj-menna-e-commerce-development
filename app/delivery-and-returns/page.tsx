'use client'
import { ArrowRight, Check, Truck, RotateCcw } from 'lucide-react'

export default function DeliveryAndReturnsPage() {
  return (
    <main className="info-page min-h-screen bg-background text-foreground" dir="rtl">
      {/* الهيدر العلوي */}
      <header className="info-header flex justify-between items-center px-6 py-4 border-b border-border">
        <a href="/" className="info-back font-bold text-lg">تكساس كيدز / Taj Menna</a>
        <a href="/" className="text-link flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          العودة للمتجر <ArrowRight size={14} className="rotate-180" />
        </a>
      </header>

      {/* عنوان الصفحة الرئيسي */}
      <section className="info-hero text-center py-10 px-4">
        <span className="eyebrow text-xs uppercase tracking-widest text-muted-foreground font-semibold">
          DELIVERY & RETURNS
        </span>
        <h1 className="text-3xl font-extrabold mt-2 text-foreground">الشحن، الاستبدال والاسترجاع</h1>
      </section>

      <div className="max-w-3xl mx-auto px-4 pb-16 space-y-8">
        
        {/* القسم الأول: سياسة الشحن والتوصيل */}
        <section className="policy-card bg-card border border-border rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4 text-primary">
            <Truck size={22} />
            <h2 className="text-xl font-bold text-foreground">سياسة الشحن والتوصيل</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">
            نحرص على توصيل طلباتكم في أسرع وقت وبأفضل كفاءة ممكنة لجميع المحافظات.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-muted/40 p-4 rounded-xl">
            <div>
              <span className="font-semibold block text-foreground">مدة التوصيل:</span>
              <span className="text-muted-foreground">من 2 إلى 4 أيام عمل حسب المحافظة.</span>
            </div>
            <div>
              <span className="font-semibold block text-foreground">رسوم الشحن:</span>
              <span className="text-muted-foreground">تُحسب تلقائياً عند إتمام الطلب بناءً على عنوانك.</span>
            </div>
          </div>
        </section>

        {/* القسم الثاني: سياسة الاستبدال والاسترجاع */}
        <section className="policy-card bg-card border border-border rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4 text-primary">
            <RotateCcw size={22} />
            <h2 className="text-xl font-bold text-foreground">سياسة الاستبدال والاسترجاع</h2>
          </div>

          {/* صندوق المقدمة */}
          <div className="bg-muted/40 p-4 rounded-xl text-sm leading-relaxed mb-6 text-foreground/90">
            نريدك أن تكون سعيدًا ومغتبطًا بمشترياتك، ونعتذر لك جدًا إذا لم تنل إعجابك. ولأي سبب كان يجعلك غير راضٍ عن المنتج، فيسعدنا جدًا تقديم خدمة الاستبدال أو الاسترجاع لجميع المنتجات المشتراة من طرفنا، وذلك بشرط استيفاء الشروط التالية:
          </div>

          <h3 className="font-bold text-base mb-4 text-foreground">الشروط والأحكام:</h3>
          
          <ul className="space-y-5 text-sm leading-relaxed text-foreground">
            <li className="flex items-start gap-3">
              <span className="bg-primary/10 text-primary p-1 rounded-full mt-1 shrink-0">
                <Check size={16} />
              </span>
              <div>
                <strong className="font-bold text-foreground">المعاينة الفورية:</strong> يمكنك معاينة وفحص المنتج في نفس اللحظة أثناء تواجد مندوب الشحن.. ونحن نقبل طلبات الاستبدال أو الاسترجاع <span className="underline font-semibold">في نفس اللحظة فقط</span>. وبمجرد مغادرة مندوب الشحن، لن نتمكن من قبول أي طلبات استبدال أو استرجاع.
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="bg-primary/10 text-primary p-1 rounded-full mt-1 shrink-0">
                <Check size={16} />
              </span>
              <div>
                <strong className="font-bold text-foreground">رسوم التوصيل:</strong> يلتزم العميل بدفع رسوم التوصيل (الشحن) في جميع الأحوال والظروف.
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="bg-primary/10 text-primary p-1 rounded-full mt-1 shrink-0">
                <Check size={16} />
              </span>
              <div>
                <strong className="font-bold text-foreground">حالة المنتج:</strong> يجب أن تكون المنتجات المسترجعة في حالتها الأصلية، وبداخل غلافها الأصلي، ومع وجود كافة البطاقات والملصقات (Tags) المرفقة بها.
              </div>
            </li>
          </ul>
        </section>

      </div>
    </main>
  )
}
