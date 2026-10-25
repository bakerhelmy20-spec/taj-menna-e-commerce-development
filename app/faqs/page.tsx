'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'

const faqs = [
  ['Placing orders', 'Browse the collection, select your preferred color, and add your piece to the bag. At checkout, review your details and confirm your order.'],
  ['Payment methods', 'We accept major credit and debit cards through our secure checkout. Your payment details are never stored on our servers.'],
  ['Product care & materials', 'Our pieces are made with thoughtfully selected materials. Follow the care guidance included with your order and store garments folded in a cool, dry place.'],
  ['Delivery', 'Orders are carefully prepared and typically arrive within 2–4 business days. You will receive an update when your order is on its way.'],
] as const

export default function FAQsPage() { const [open, setOpen] = useState(0); return <main className="info-page"><header className="info-header"><a href="/" className="info-back">Taj Menna</a><a href="/" className="text-link">Back to shop</a></header><section className="info-hero"><span className="eyebrow">A LITTLE CLARITY</span><h1>Frequently asked.</h1><p>Everything you need to know about shopping with Taj Menna.</p></section><section className="faq-list" aria-label="Frequently asked questions">{faqs.map(([question, answer], index) => <div className={`faq-item ${open === index ? 'open' : ''}`} key={question}><button type="button" aria-expanded={open === index} onClick={() => setOpen(open === index ? -1 : index)}><span>{question}</span><ChevronDown size={18}/></button>{open === index && <p>{answer}</p>}</div>)}</section><footer className="info-footer"><span>© 2026 Taj Menna. All rights reserved.</span><a href="/contact">Still have questions?</a></footer></main> }
