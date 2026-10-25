'use client'

import { FormEvent, useState } from 'react'
import { ArrowRight, Camera, Check, Mail, MapPin } from 'lucide-react'

const instagram = 'https://www.instagram.com/taj_menna?srtk=dDk3aWVqb3FseTJs'

export default function ContactPage() {
  const [sent, setSent] = useState(false)
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setSent(true) }
  return <main className="info-page"><header className="info-header"><a href="/" className="info-back">Taj Menna</a><a href="/" className="text-link">Back to shop <ArrowRight size={14}/></a></header><section className="info-hero"><span className="eyebrow">WE&apos;RE HERE FOR YOU</span><h1>Contact us.</h1><p>Questions about a piece, an order, or finding the right fit? We&apos;d love to hear from you.</p></section><div className="info-grid"><form className="info-form" onSubmit={submit}><label>Name<input required name="name" placeholder="Your name" /></label><label>Email<input required type="email" name="email" placeholder="you@example.com" /></label><label>Subject<input required name="subject" placeholder="How can we help?" /></label><label>Message<textarea required name="message" rows={6} placeholder="Tell us a little more..." /></label><button className="dark-button" type="submit">{sent ? <><Check size={15}/> Message sent</> : <>Send message <ArrowRight size={15}/></>}</button></form><aside className="info-aside"><div><Mail size={18}/><strong>Email</strong><a href="mailto:hello@tajmenna.com">hello@tajmenna.com</a></div><div><MapPin size={18}/><strong>Order inquiries</strong><p>Include your order number and we&apos;ll make sure your question reaches the right person.</p></div><div><Camera size={18}/><strong>Follow along</strong><a href={instagram} target="_blank" rel="noopener noreferrer">Instagram</a></div></aside></div><InfoFooter/></main>
}
function InfoFooter() { return <footer className="info-footer"><span>© 2026 Taj Menna. All rights reserved.</span><a href="/">Shop Taj Menna</a></footer> }
