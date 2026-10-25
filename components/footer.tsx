'use client'

import { Camera } from 'lucide-react'

const instagram = 'https://www.instagram.com/taj_menna?srtk=dDk3aWVqb3FseTJs'
const logo = 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/10101010-CCyyZSLgpFrIKri7cWYOoMysCHP786.jpeg'

function Logo() {
  return <div className="logo"><img className="brand-logo" src={logo} alt="Taj Menna" /><span className="brand-name">Taj Menna</span></div>
}

export function Footer() {
  return <footer><div className="footer-brand"><Logo/><p>Quietly confident. Beautifully you.</p><a className="footer-instagram" href={instagram} target="_blank" rel="noopener noreferrer" aria-label="Taj Menna on Instagram"><Camera size={16}/><span>Instagram</span></a></div><div className="footer-column"><strong>Customer care</strong><a href="/contact">Contact us</a><a href="/faqs">FAQs</a><a href="/delivery-and-returns">Delivery & returns</a></div><div className="footer-column"><strong>Shop & links</strong><a href="/#collection">Shop collection</a><a href="/our-story">Our story</a><a href="/delivery-and-returns">Shipping policy</a></div><div className="footer-bottom"><span>© 2026 Taj Menna. All rights reserved.</span></div></footer>
}
