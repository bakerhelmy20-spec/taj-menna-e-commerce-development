import { ArrowRight, Clock3, MapPin, PhoneCall, Truck } from 'lucide-react'

const sections = [
  { icon: MapPin, title: 'مناطق التوصيل', body: 'نقدم خدمة التوصيل لجميع محافظات جمهورية مصر العربية، بعناية واهتمام حتى يصل طلبك بأمان.' },
  { icon: Clock3, title: 'مدة التوصيل', body: 'عادةً تتراوح مدة الشحن بين 2 إلى 5 أيام عمل، وذلك حسب المحافظة وموقع التسليم.' },
  { icon: Truck, title: 'تكلفة الشحن', body: 'تختلف تكلفة الشحن حسب المحافظة، وتظهر بوضوح للعميل قبل تأكيد الطلب في صفحة الدفع.' },
  { icon: PhoneCall, title: 'تتبع الطلب واستلامه', body: 'يرجى التأكد من الرد على اتصال مندوب الشحن عند وصوله، لضمان استلام الطلب في الموعد المحدد وتجنب تأخير التوصيل.' },
]

export default function ShippingPolicyPage() {
  return <main className="info-page shipping-policy" dir="rtl">
    <header className="info-header"><a href="/" className="info-back">Taj Menna</a><a href="/" className="text-link"><ArrowRight size={14} /> العودة للتسوق</a></header>
    <section className="info-hero shipping-hero"><span className="eyebrow">TAJ MENNA · DELIVERY</span><h1>سياسة الشحن والتوصيل</h1><p>نحرص على أن تصلك اختياراتك من تاج منه بسهولة، وفي الوقت المناسب.</p></section>
    <div className="shipping-grid">{sections.map(({ icon: Icon, title, body }) => <section className="shipping-card" key={title}><div className="shipping-icon"><Icon size={20} strokeWidth={1.5} /></div><h2>{title}</h2><p>{body}</p></section>)}</div>
    <section className="shipping-note"><span className="eyebrow">ملاحظة مهمة</span><p>بعد تأكيد طلبك، يرجى إبقاء هاتفك متاحًا للتواصل مع مندوب الشحن. نحن هنا لمساعدتك في كل خطوة.</p></section>
  </main>
}
