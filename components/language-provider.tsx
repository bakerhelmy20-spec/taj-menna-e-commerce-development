'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'

type Language = 'en' | 'ar'
type TranslationKey = keyof typeof translations.en

type LanguageContextValue = { language: Language; setLanguage: (language: Language) => void; toggleLanguage: () => void; isArabic: boolean; t: (key: TranslationKey) => string }

const translations = {
  en: {
    shop: 'Shop', story: 'Our story', contact: 'Contact us', faqs: 'FAQs', cart: 'Cart', account: 'Account', search: 'Search collection', collection: 'The collection', addToBag: 'Add to bag', buyNow: 'Buy now', outOfStock: 'Out of stock', selectColor: 'Select a color', quickView: 'Quick view', sort: 'Sort', featured: 'Featured', newest: 'Newest arrivals', priceLow: 'Price: low to high', priceHigh: 'Price: high to low', heroTitle: 'Elevate your modest elegance.', heroBody: 'Thoughtfully crafted scarves for the woman who finds beauty in every detail.', shopCollection: 'Shop collection', curated: 'CURATED FOR YOU', promise: 'THE TAJ MENNA PROMISE', cherished: 'Made to be cherished.', premium: 'Premium fabrics', premiumBody: '100% thoughtfully selected materials, made for everyday luxury.', express: 'Express delivery', expressBody: 'Your order, beautifully wrapped and at your door in 2–5 days.', returns: 'Easy returns', returnsBody: 'Not quite right? Enjoy a simple 14-day return experience.', emptyProducts: 'No products available yet', emptyProductsBody: 'Published products will appear here once they are added in the admin dashboard.', yourSelection: 'YOUR SELECTION', yourBag: 'Your bag', emptyBag: 'Your bag is waiting for something beautiful.', subtotal: 'Subtotal', deliveryCalculated: 'Delivery calculated at checkout', checkout: 'Proceed to checkout', orderConfirmed: 'ORDER CONFIRMED', thankYou: 'Thank you for your order.', continueShopping: 'Continue shopping', allRights: '© 2026 Taj Menna. All rights reserved.', backToShop: 'Back to shop', storyEyebrow: 'THE TAJ MENNA STORY', storyIntro: 'Modest fashion, thoughtfully made. Pieces that let you feel beautifully yourself, through every season and every moment.', quietView: 'A quiet point of view', designed: 'Designed for the way you live.', vision: 'The vision & craft', materialsHeading: 'Beautiful materials. Beautifully made.', essence: 'Brand essence', essenceHeading: 'Elegance, with confidence.', explore: 'Explore the collection →', contactEyebrow: 'WE\'RE HERE FOR YOU', contactHeading: 'Contact us.', contactIntro: 'Questions about a piece, an order, or finding the right fit? We\'d love to hear from you.', name: 'Name', email: 'Email', subject: 'Subject', message: 'Message', sendMessage: 'Send message', messageSent: 'Message sent', orderInquiries: 'Order inquiries', followAlong: 'Follow along', faqEyebrow: 'A LITTLE CLARITY', faqHeading: 'Frequently asked.', faqIntro: 'Everything you need to know about shopping with Taj Menna.', placingOrders: 'Placing orders', paymentMethods: 'Payment methods', productCare: 'Product care & materials', delivery: 'Delivery', deliveryHeading: 'Delivery & returns', languageEnglish: 'English', languageArabic: 'العربية'
  },
  ar: {
    shop: 'تسوق', story: 'قصتنا', contact: 'تواصل معنا', faqs: 'الأسئلة الشائعة', cart: 'السلة', account: 'الحساب', search: 'ابحثي في التشكيلة', collection: 'التشكيلة', addToBag: 'إضافة للسلة', buyNow: 'اشترِ الآن', outOfStock: 'نفدت الكمية', selectColor: 'اختاري اللون', quickView: 'عرض سريع', sort: 'ترتيب', featured: 'مميز', newest: 'أحدث الإضافات', priceLow: 'السعر: من الأقل للأعلى', priceHigh: 'السعر: من الأعلى للأقل', heroTitle: 'ارتقي بأناقتك المحتشمة.', heroBody: 'أوشحة مصممة بعناية للمرأة التي ترى الجمال في كل تفصيلة.', shopCollection: 'تسوقي التشكيلة', curated: 'مختارات لكِ', promise: 'وعد تاج منة', cherished: 'صُنعت لتُحب.', premium: 'أقمشة فاخرة', premiumBody: 'خامات مختارة بعناية، لفخامة يومية.', express: 'توصيل سريع', expressBody: 'طلبك مغلف بأناقة ويصل إلى بابك خلال ٢–٥ أيام.', returns: 'استرجاع سهل', returnsBody: 'إن لم يناسبك، استمتعي بتجربة استرجاع بسيطة خلال ١٤ يومًا.', emptyProducts: 'لا توجد منتجات متاحة بعد', emptyProductsBody: 'ستظهر المنتجات المنشورة هنا عند إضافتها من لوحة الإدارة.', yourSelection: 'اختياراتك', yourBag: 'حقيبتك', emptyBag: 'حقيبتك بانتظار ما يليق بك.', subtotal: 'الإجمالي الفرعي', deliveryCalculated: 'يُحسب التوصيل عند إتمام الطلب', checkout: 'إتمام الطلب', orderConfirmed: 'تم تأكيد الطلب', thankYou: 'شكرًا لطلبك.', continueShopping: 'متابعة التسوق', allRights: '© 2026 Taj Menna. جميع الحقوق محفوظة.', backToShop: 'العودة للتسوق', storyEyebrow: 'قصة تاج منة', storyIntro: 'أزياء محتشمة مصممة بعناية. قطع تمنحك شعورك الجميل الحقيقي في كل موسم وكل لحظة.', quietView: 'رؤية هادئة', designed: 'مصممة لطريقة حياتك.', vision: 'الرؤية والحرفية', materialsHeading: 'خامات جميلة. صُنعت بإتقان.', essence: 'جوهر العلامة', essenceHeading: 'أناقة بثقة.', explore: 'اكتشفي التشكيلة ←', contactEyebrow: 'نحن هنا من أجلك', contactHeading: 'تواصلي معنا.', contactIntro: 'لديك سؤال عن قطعة أو طلب أو المقاس المناسب؟ يسعدنا أن نسمع منك.', name: 'الاسم', email: 'البريد الإلكتروني', subject: 'الموضوع', message: 'الرسالة', sendMessage: 'إرسال الرسالة', messageSent: 'تم إرسال الرسالة', orderInquiries: 'استفسارات الطلبات', followAlong: 'تابعينا', faqEyebrow: 'كل ما يهمك', faqHeading: 'الأسئلة الشائعة.', faqIntro: 'كل ما تحتاجينه للتسوق من تاج منة.', placingOrders: 'تقديم الطلبات', paymentMethods: 'طرق الدفع', productCare: 'العناية بالمنتجات والخامات', delivery: 'التوصيل', deliveryHeading: 'التوصيل والاسترجاع', languageEnglish: 'English', languageArabic: 'العربية'
  }
} as const

// New key so visitors who were silently saved as 'en' under the old default now see Arabic first.
const LANGUAGE_STORAGE_KEY = 'taj-menna-language-preference'

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('ar')
  useEffect(() => { const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY); if (saved === 'ar' || saved === 'en') setLanguageState(saved) }, [])
  useEffect(() => { document.documentElement.lang = language; document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr' }, [language])
  const value = useMemo(() => {
    const setLanguage = (next: Language) => { window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next); setLanguageState(next) }
    return { language, setLanguage, toggleLanguage: () => setLanguage(language === 'en' ? 'ar' : 'en'), isArabic: language === 'ar', t: (key: TranslationKey) => translations[language][key] }
  }, [language])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() { const context = useContext(LanguageContext); if (!context) throw new Error('useLanguage must be used inside LanguageProvider'); return context }
