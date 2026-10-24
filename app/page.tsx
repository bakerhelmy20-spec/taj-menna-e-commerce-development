'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { ArrowRight, BarChart3, Bell, Check, ChevronDown, ChevronLeft, CircleUserRound, CreditCard, Heart, LayoutDashboard, Package, Plus, Search, Settings, ShoppingBag, ShoppingCart, Star, Truck, Users, X, Eye, Download, SlidersHorizontal, ToggleLeft, ToggleRight } from 'lucide-react'

type Product = { id: number; name: string; category: string; price: number; oldPrice?: number; rating: number; image: string; stock: number; color: string; published: boolean; createdAt: number }
type CartItem = Product & { quantity: number }
type Order = { id: string; customer: string; phone: string; total: number; date: string; status: string; address: string; payment: string; items: string[] }

const initialProducts: Product[] = [
  { id: 1, name: 'Noura Silk Chiffon', category: 'Chiffon', price: 680, oldPrice: 820, rating: 4.9, image: 'https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?auto=format&fit=crop&w=700&q=85', stock: 28, color: 'Rose dust', published: true, createdAt: 6 },
  { id: 2, name: 'Mira Soft Crepe', category: 'Crepe', price: 540, rating: 4.8, image: 'https://images.unsplash.com/photo-1618244972963-dbee1a7edc95?auto=format&fit=crop&w=700&q=85', stock: 42, color: 'Vanilla', published: true, createdAt: 5 },
  { id: 3, name: 'Lina Everyday Jersey', category: 'Jersey', price: 390, rating: 4.7, image: 'https://images.unsplash.com/photo-1601924928370-2b4d5f0d94b4?auto=format&fit=crop&w=700&q=85', stock: 64, color: 'Sage', published: true, createdAt: 4 },
  { id: 4, name: 'Amal Cotton Modal', category: 'Cotton', price: 450, rating: 4.9, image: 'https://images.unsplash.com/photo-1584187831033-0b9a9e1a8f5a?auto=format&fit=crop&w=700&q=85', stock: 15, color: 'Sand', published: true, createdAt: 3 },
  { id: 5, name: 'Layla Satin Touch', category: 'Silk', price: 760, rating: 5, image: 'https://images.unsplash.com/photo-1551488831-00ddcb6c6bd3?auto=format&fit=crop&w=700&q=85', stock: 22, color: 'Blush', published: true, createdAt: 2 },
  { id: 6, name: 'Dalia Pleated Shawl', category: 'Accessories', price: 620, rating: 4.8, image: 'https://images.unsplash.com/photo-1596755389378-c31d21fd1273?auto=format&fit=crop&w=700&q=85', stock: 9, color: 'Terracotta', published: true, createdAt: 1 },
]
const categories = ['All', 'Chiffon', 'Crepe', 'Jersey', 'Cotton', 'Silk', 'Accessories']
const initialOrders: Order[] = [
  { id: '#TM-1048', customer: 'Mariam Hassan', phone: '+20 101 234 5678', total: 1360, date: 'Oct 24, 2024', status: 'Processing', address: '12 Zamalek Street, Cairo', payment: 'Cash on delivery', items: ['Noura Silk Chiffon × 2'] },
  { id: '#TM-1047', customer: 'Sara Khaled', phone: '+20 112 456 7890', total: 780, date: 'Oct 24, 2024', status: 'Pending', address: '8 Maadi Gardens, Cairo', payment: 'Cash on delivery', items: ['Lina Everyday Jersey × 2'] },
  { id: '#TM-1046', customer: 'Yasmin Ahmed', phone: '+20 100 987 6543', total: 2160, date: 'Oct 23, 2024', status: 'Shipped', address: '21 Smouha Avenue, Alexandria', payment: 'Cash on delivery', items: ['Mira Soft Crepe × 4'] },
  { id: '#TM-1045', customer: 'Nour Adel', phone: '+20 115 333 2211', total: 540, date: 'Oct 23, 2024', status: 'Delivered', address: '4 Heliopolis Road, Cairo', payment: 'Cash on delivery', items: ['Mira Soft Crepe × 1'] },
]

function Logo() { return <div className="logo"><span className="logo-mark">T</span><div><div className="logo-name">Taj Menna</div><div className="logo-sub">MODESTLY YOURS</div></div></div> }
function Stars({ rating }: { rating: number }) { return <span className="stars" aria-label={`${rating} out of 5 stars`}>{[1, 2, 3, 4, 5].map(i => <Star key={i} size={12} fill={i <= Math.round(rating) ? 'currentColor' : 'none'} />)}</span> }

export default function Page() {
  const [view, setView] = useState<'store' | 'admin'>('store')
  const [adminLoginOpen, setAdminLoginOpen] = useState(false)
  const [adminUser, setAdminUser] = useState<{ id: string; email?: string } | null>(null)
  const [products, setProducts] = useState(initialProducts)
  const [category, setCategory] = useState('All')
  const [sort, setSort] = useState('featured')
  const [cart, setCart] = useState<CartItem[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [quickView, setQuickView] = useState<Product | null>(null)
  const [checkout, setCheckout] = useState(false)
  const [confirmation, setConfirmation] = useState<{ id: string; total: number } | null>(null)
  const [adminTab, setAdminTab] = useState('Overview')
  const [currency, setCurrency] = useState('EGP')
  const [search, setSearch] = useState('')
  const [productModal, setProductModal] = useState(false)
  const [notice, setNotice] = useState('')
  const [orders, setOrders] = useState(initialOrders)

  useEffect(() => {
    const client = supabase
    if (!client) return
    void client.from('products').select('*').eq('is_published', true).order('created_at', { ascending: false }).then(({ data, error }) => {
      if (!error && data?.length) setProducts(data.map((p) => ({ id: Number(p.id), name: p.title, category: p.category, price: Number(p.price), rating: 4.8, image: p.image_url, stock: p.stock, color: 'Signature', published: p.is_published, createdAt: new Date(p.created_at).getTime() })))
    })
    void client.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const { data: profile } = await client.from('profiles').select('role').eq('id', user.id).maybeSingle()
      if (profile?.role === 'admin') setAdminUser({ id: user.id, email: user.email })
    })
  }, [])

  const loadAdminData = async (userOverride = adminUser) => {
    if (!supabase || !userOverride) return
    const [productResult, orderResult] = await Promise.all([
      supabase.from('products').select('*').order('created_at', { ascending: false }),
      supabase.from('orders').select('*, order_items(quantity, unit_price, products(title))').order('created_at', { ascending: false }),
    ])
    if (!productResult.error && productResult.data) setProducts(productResult.data.map((p) => ({ id: Number(p.id), name: p.title, category: p.category, price: Number(p.price), rating: 4.8, image: p.image_url, stock: p.stock, color: 'Signature', published: p.is_published, createdAt: new Date(p.created_at).getTime() })))
    if (!orderResult.error && orderResult.data) setOrders(orderResult.data.map((o) => ({ id: o.order_number, customer: o.customer_name, phone: o.customer_phone, total: Number(o.total_amount), date: new Date(o.created_at).toLocaleDateString(), status: o.status, address: o.delivery_address, payment: o.payment_method, items: (o.order_items ?? []).map((item: { quantity: number; products?: { title?: string } }) => `${item.products?.title ?? 'Product'} × ${item.quantity}`) })))
  }

  const filtered = useMemo(() => [...products].filter(p => p.published && (category === 'All' || p.category === category) && p.name.toLowerCase().includes(search.toLowerCase())).sort((a, b) => sort === 'price-low' ? a.price - b.price : sort === 'price-high' ? b.price - a.price : sort === 'newest' ? b.createdAt - a.createdAt : a.id - b.id), [products, category, search, sort])
  const cartCount = cart.reduce((n, item) => n + item.quantity, 0)
  const subtotal = cart.reduce((n, item) => n + item.price * item.quantity, 0)
  const money = (n: number) => currency === 'USD' ? `$${(n / 48).toFixed(2)}` : `${n.toLocaleString()} EGP`
  const flash = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 2200) }
  const addToCart = (product: Product) => { setCart(current => { const found = current.find(item => item.id === product.id); return found ? current.map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item) : [...current, { ...product, quantity: 1 }] }); flash(`${product.name} added to your bag`) }
  const updateQty = (id: number, delta: number) => setCart(items => items.map(item => item.id === id ? { ...item, quantity: Math.max(1, item.quantity + delta) } : item))
  const openAdmin = async () => {
    if (!supabase) { flash('Connect Supabase before opening the admin portal'); return }
    if (adminUser) { await loadAdminData(); setView('admin'); return }
    setAdminLoginOpen(true)
  }

  const signOutAdmin = async () => {
    await supabase?.auth.signOut()
    setAdminUser(null)
    setView('store')
    flash('Admin session ended')
  }

  const togglePublished = async (id: number) => {
    const current = products.find((item) => item.id === id)
    if (!current) return
    const published = !current.published
    setProducts(items => items.map(item => item.id === id ? { ...item, published } : item))
    if (supabase) await supabase.from('products').update({ is_published: published }).eq('id', id)
  }

  const createOrder = async () => {
    const orderNumber = `#TM-${1050 + orders.length}`
    if (supabase) {
      const { data: order, error } = await supabase.from('orders').insert({ order_number: orderNumber, customer_name: 'New customer', customer_phone: 'Pending', delivery_address: 'Provided at checkout', total_amount: subtotal, payment_method: 'Cash on delivery' }).select('id').single()
      if (!error && order) await supabase.from('order_items').insert(cart.map((item) => ({ order_id: order.id, product_id: item.id, quantity: item.quantity, unit_price: item.price })))
    }
    setOrders(current => [{ id: orderNumber, customer: 'New customer', phone: 'Pending', total: subtotal, date: 'Today', status: 'Pending', address: 'Provided at checkout', payment: 'Cash on delivery', items: cart.map(item => `${item.name} × ${item.quantity}`) }, ...current])
    setConfirmation({ id: orderNumber, total: subtotal }); setCheckout(false); setCartOpen(false); setCart([])
  }

  return <main className="app-shell">
    <div className="top-note">Complimentary delivery on orders over 1,500 EGP <span>•</span> Pay securely on delivery</div>
    <header className="site-header"><Logo/><nav className="main-nav"><button className={view === 'store' ? 'active' : ''} onClick={() => setView('store')}>Shop</button><button onClick={() => flash('Our story is coming soon')}>Our story</button><button onClick={() => flash('Journal is coming soon')}>Journal</button></nav><div className="header-actions"><div className="search-wrap"><Search size={16}/><input aria-label="Search collection" placeholder="Search collection" value={search} onChange={e => setSearch(e.target.value)} /></div><select aria-label="Currency" value={currency} onChange={e => setCurrency(e.target.value)}><option>EGP</option><option>USD</option></select><button className="icon-button" aria-label="Account" onClick={() => flash('Account access is coming soon')}><CircleUserRound size={20}/></button><button className="bag-button" onClick={() => setCartOpen(true)} aria-label={`Shopping cart with ${cartCount} items`}><ShoppingBag size={20}/><span>{cartCount}</span></button><button className="admin-link" onClick={() => void openAdmin()}>Staff sign in <ArrowRight size={14}/></button></div></header>
    {view === 'store' ? <>
      <section className="hero"><div className="hero-copy"><span className="eyebrow">THE AUTUMN EDIT · 2024</span><h1>Elevate your<br/><em>modest</em> elegance.</h1><p>Thoughtfully crafted scarves for the woman who finds beauty in every detail.</p><button className="dark-button" onClick={() => document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' })}>Shop collection <ArrowRight size={15}/></button></div><div className="hero-aside"><span>01 / 03</span><div className="hero-line"/><span>Quiet luxury</span></div></section>
      <section className="collection" id="collection"><div className="section-heading"><div><span className="eyebrow">CURATED FOR YOU</span><h2>The collection</h2></div><p>Pieces designed to move with you,<br/>from morning light to evening glow.</p></div><div className="catalog-tools"><div className="category-tabs">{categories.map(item => <button key={item} className={category === item ? 'selected' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div><label className="sort-control"><SlidersHorizontal size={14}/><span>Sort</span><select aria-label="Sort products" value={sort} onChange={e => setSort(e.target.value)}><option value="featured">Featured</option><option value="newest">Newest arrivals</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label></div><div className="product-grid">{filtered.map(product => <article className="product-card" key={product.id}><div className="product-image"><img src={product.image} alt={product.name}/><button className="heart" aria-label={`Save ${product.name}`} onClick={() => flash(`${product.name} saved to wishlist`)}><Heart size={17}/></button>{product.oldPrice && <span className="sale-badge">SALE</span>}<button className="quick-view" onClick={() => setQuickView(product)}>Quick view</button></div><div className="product-info"><div><span className="product-category">{product.category}</span><h3>{product.name}</h3></div><div className="product-meta"><div><Stars rating={product.rating}/><span className="rating">{product.rating}</span></div><strong>{money(product.price)}</strong></div><button className="add-button" onClick={() => addToCart(product)}>Add to bag <Plus size={15}/></button></div></article>)}</div></section>
      <section className="values"><div className="section-heading centered"><span className="eyebrow">THE TAJ MENNA PROMISE</span><h2>Made to be cherished.</h2></div><div className="value-grid"><div><Package size={25}/><h3>Premium fabrics</h3><p>100% thoughtfully selected materials, made for everyday luxury.</p></div><div><Truck size={25}/><h3>Express delivery</h3><p>Your order, beautifully wrapped and at your door in 2–4 days.</p></div><div><Heart size={25}/><h3>Easy returns</h3><p>Not quite right? Enjoy a simple 14-day return experience.</p></div></div></section>
      <footer><div><Logo/><p>Quietly confident. Beautifully you.</p></div><div className="footer-links"><div><strong>Explore</strong><button onClick={() => document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' })}>Shop collection</button><button onClick={() => flash('Our story is coming soon')}>Our story</button><button onClick={() => flash('Journal is coming soon')}>Journal</button></div><div><strong>Client care</strong><button onClick={() => flash('We will be in touch soon')}>Contact us</button><button onClick={() => flash('Delivery takes 2–4 days')}>Delivery & returns</button><button onClick={() => flash('FAQ support is coming soon')}>FAQs</button></div><div className="newsletter"><strong>Join our world</strong><p>New collections, considered stories, and a little inspiration.</p><div><input aria-label="Email address" placeholder="Your email address"/><button aria-label="Subscribe" onClick={() => flash('Welcome to our world')}><ArrowRight size={15}/></button></div></div></div><div className="footer-bottom"><span>© 2024 Taj Menna. Made with intention.</span><span>Instagram &nbsp; Pinterest</span></div></footer>
    </> : adminUser ? <Admin orders={orders} products={products} onTogglePublished={togglePublished} onBack={() => setView('store')} onSignOut={() => void signOutAdmin()} tab={adminTab} setTab={setAdminTab} money={money} onAdd={() => setProductModal(true)} onNotify={() => flash('You are all caught up')} /> : null}
    {notice && <div className="toast" role="status"><Check size={16}/> {notice}</div>}
    {cartOpen && <div className="overlay" onClick={() => setCartOpen(false)}><aside className="cart-drawer" onClick={e => e.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">YOUR SELECTION</span><h2>Your bag <small>({cartCount})</small></h2></div><button onClick={() => setCartOpen(false)} aria-label="Close cart"><X/></button></div><div className="cart-items">{cart.length === 0 ? <div className="empty-cart"><ShoppingBag size={28}/><p>Your bag is waiting for something beautiful.</p></div> : cart.map(item => <div className="cart-item" key={item.id}><img src={item.image} alt=""/><div><h3>{item.name}</h3><span>{item.color}</span><strong>{money(item.price)}</strong><div className="qty"><button onClick={() => updateQty(item.id, -1)}>-</button><span>{item.quantity}</span><button onClick={() => updateQty(item.id, 1)}>+</button></div></div></div>)}</div><div className="cart-total"><div><span>Subtotal</span><strong>{money(subtotal)}</strong></div><small>Delivery calculated at checkout</small><button className="dark-button full" disabled={!cart.length} onClick={() => setCheckout(true)}>Proceed to checkout <ArrowRight size={15}/></button></div></aside></div>}
    {quickView && <div className="overlay" onClick={() => setQuickView(null)}><div className="quick-modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setQuickView(null)} aria-label="Close product preview"><X/></button><img src={quickView.image} alt={quickView.name}/><div><span className="eyebrow">{quickView.category}</span><h2>{quickView.name}</h2><Stars rating={quickView.rating}/><p>Soft, fluid and made for all-day ease. A considered essential for your wardrobe.</p><strong className="modal-price">{money(quickView.price)}</strong><button className="dark-button full" onClick={() => { addToCart(quickView); setQuickView(null) }}>Add to bag <Plus size={15}/></button></div></div></div>}
    {checkout && <Checkout total={money(subtotal)} onClose={() => setCheckout(false)} onDone={() => void createOrder()} />}
    {confirmation && <div className="overlay" onClick={() => setConfirmation(null)}><div className="confirmation-modal" onClick={e => e.stopPropagation()}><div className="success-mark"><Check size={24}/></div><span className="eyebrow">ORDER CONFIRMED</span><h2>Thank you for your order.</h2><p>Your Cash on Delivery order is on its way to being prepared.</p><div className="confirmation-detail"><span>Order number</span><strong>{confirmation.id}</strong><span>Total</span><strong>{money(confirmation.total)}</strong><span>Payment</span><strong>Cash on delivery</strong></div><button className="dark-button full" onClick={() => setConfirmation(null)}>Continue shopping <ArrowRight size={15}/></button></div></div>}
    {adminLoginOpen && <AdminLogin onClose={() => setAdminLoginOpen(false)} onSuccess={async (user) => { setAdminUser(user); setAdminLoginOpen(false); await loadAdminData(user); setView('admin') }} />}
    {productModal && adminUser && <ProductModal onClose={() => setProductModal(false)} onSave={() => { setProductModal(false); flash('Product added to catalogue') }} />}
  </main>
}

function AdminLogin({ onClose, onSuccess }: { onClose: () => void; onSuccess: (user: { id: string; email?: string }) => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase) return setError('Supabase is not configured.')
    setBusy(true); setError('')
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (authError || !data.user) { setBusy(false); setError('Sign-in failed. Check your credentials.'); return }
    const { data: profile, error: profileError } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
    if (profileError || profile?.role !== 'admin') { await supabase.auth.signOut(); setBusy(false); setError('This account is not authorized for the admin dashboard.'); return }
    await onSuccess({ id: data.user.id, email: data.user.email }); setBusy(false)
  }
  return <div className="overlay" onClick={onClose}><div className="form-modal auth-modal" onClick={event => event.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">RESTRICTED AREA</span><h2>Staff sign in</h2></div><button onClick={onClose} aria-label="Close admin sign in"><X/></button></div><p className="auth-copy">Use an authorized Supabase Auth account to access sales, inventory, and orders.</p><form onSubmit={submit}><label>Email address<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>{error && <p className="auth-error" role="alert">{error}</p>}<button className="dark-button full" disabled={busy}>{busy ? 'Verifying…' : 'Continue securely'} <ArrowRight size={15}/></button></form></div></div> }

function Checkout({ total, onClose, onDone }: { total: string; onClose: () => void; onDone: () => void }) { const [step, setStep] = useState(1); return <div className="overlay" onClick={onClose}><div className="checkout-modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={onClose} aria-label="Close checkout"><X/></button><span className="eyebrow">CHECKOUT · 0{step} / 03</span><h2>{step === 1 ? 'Where shall we deliver?' : step === 2 ? 'How can we reach you?' : 'One last detail.'}</h2><div className="progress"><i className={step >= 1 ? 'on' : ''}/><i className={step >= 2 ? 'on' : ''}/><i className={step >= 3 ? 'on' : ''}/></div>{step === 1 && <div className="field-grid"><label>Full name<input required placeholder="Your full name"/></label><label>City<input required placeholder="Cairo"/></label><label className="wide">Address<input required placeholder="Street, building, apartment"/></label></div>}{step === 2 && <div className="field-grid"><label className="wide">Phone number<input required placeholder="+20 1XX XXX XXXX"/></label><label className="wide">Email address<input type="email" placeholder="you@example.com"/></label></div>}{step === 3 && <div className="payment-choice"><CreditCard size={22}/><div><strong>Cash on delivery</strong><p>Pay when your Taj Menna parcel arrives.</p></div><Check size={18}/></div>}<div className="checkout-foot"><span>Total <strong>{total}</strong></span><button className="dark-button" onClick={() => step < 3 ? setStep(step + 1) : onDone()}>{step < 3 ? 'Continue' : 'Place order'} <ArrowRight size={15}/></button></div></div></div> }

function ProductModal({ onClose, onSave }: { onClose: () => void; onSave: () => void }) { return <div className="overlay" onClick={onClose}><div className="form-modal" onClick={e => e.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">CATALOGUE</span><h2>Add product</h2></div><button onClick={onClose} aria-label="Close add product"><X/></button></div><label>Product title<input placeholder="e.g. Noor Silk Chiffon"/></label><label>Category<select><option>Chiffon</option><option>Crepe</option><option>Jersey</option></select></label><div className="form-row"><label>Price<input placeholder="680"/></label><label>Stock count<input placeholder="24"/></label></div><label>Image URL<input placeholder="https://..."/></label><button className="dark-button full" onClick={onSave}>Save product <Check size={15}/></button></div></div> }

function Admin({ onBack, onSignOut, tab, setTab, money, onAdd, orders, products, onTogglePublished, onNotify }: { onBack: () => void; onSignOut: () => void; tab: string; setTab: (tab: string) => void; money: (n: number) => string; onAdd: () => void; orders: Order[]; products: Product[]; onTogglePublished: (id: number) => void; onNotify: () => void }) { const nav = [{ name: 'Overview', icon: LayoutDashboard }, { name: 'Products', icon: Package }, { name: 'Orders', icon: ShoppingCart }, { name: 'Customers', icon: Users }, { name: 'Analytics', icon: BarChart3 }, { name: 'Settings', icon: Settings }]; const [orderSearch, setOrderSearch] = useState(''); const [selectedOrder, setSelectedOrder] = useState<Order | null>(null); const [productSearch, setProductSearch] = useState(''); const filteredProducts = products.filter(p => p.name.toLowerCase().includes(productSearch.toLowerCase())); return <section className="admin-layout"><aside className="admin-sidebar"><Logo/><div className="admin-nav">{nav.map(({ name, icon: Icon }) => <button className={tab === name ? 'active' : ''} onClick={() => setTab(name)} key={name}><Icon size={17}/>{name}</button>)}</div><button className="store-link" onClick={onBack}><ChevronLeft size={16}/> Back to storefront</button><button className="store-link" onClick={onSignOut}><X size={16}/> Sign out securely</button><div className="admin-user"><div className="avatar">AM</div><div><strong>Admin Menna</strong><span>Store manager</span></div></div></aside><div className="admin-main"><header className="admin-header"><div><span className="eyebrow">TAJ MENNA / ADMIN</span><h1>{tab === 'Overview' ? 'Good morning, Menna.' : tab}</h1></div><div className="admin-head-actions"><button className="notification-button" onClick={onNotify} aria-label="New order notifications"><Bell size={18}/><span>2</span></button><div className="date-pill">Oct 18 – Oct 24, 2024 <ChevronDown size={14}/></div><button className="icon-button" onClick={() => setTab('Settings')} aria-label="Open settings"><Settings size={18}/></button></div></header><div className="quick-actions"><button onClick={onAdd}><Plus size={15}/> Quick add product</button><button onClick={() => downloadOrders(orders)}><Download size={15}/> Export orders CSV</button><label><Search size={15}/><input aria-label="Search admin" placeholder="Search orders or products" value={tab === 'Products' ? productSearch : orderSearch} onChange={e => tab === 'Products' ? setProductSearch(e.target.value) : setOrderSearch(e.target.value)}/></label></div>{tab === 'Overview' && <><div className="metric-grid"><Metric label="Total revenue" value={money(184620)} change="+12.8%" icon={CreditCard}/><Metric label="Total orders" value="1,284" change="+8.2%" icon={ShoppingBag}/><Metric label="Products in stock" value="2,048" change="+4.6%" icon={Package}/><Metric label="Active customers" value="8,429" change="+18.4%" icon={Users}/></div><div className="admin-card orders-card"><div className="card-head"><div><span className="eyebrow">RECENT ACTIVITY</span><h2>Latest orders</h2></div><button className="text-button" onClick={() => setTab('Orders')}>View all <ArrowRight size={14}/></button></div><OrderTable orders={orders.slice(0, 4)} money={money} onSelect={setSelectedOrder}/></div></>}{tab === 'Products' && <div className="admin-card products-admin"><div className="card-head"><div><span className="eyebrow">CATALOGUE</span><h2>Product management</h2></div><button className="dark-button" onClick={onAdd}><Plus size={15}/> Add product</button></div><div className="table-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock status</th><th>Published</th></tr></thead><tbody>{filteredProducts.map(p => <tr key={p.id}><td><strong>{p.name}</strong></td><td>{p.category}</td><td>{money(p.price)}</td><td><span className={`stock-status ${p.stock === 0 ? 'out' : p.stock < 12 ? 'low' : 'in'}`}><i/>{p.stock === 0 ? 'Out of stock' : p.stock < 12 ? `Low stock · ${p.stock}` : `In stock · ${p.stock}`}</span></td><td><button className="publish-toggle" onClick={() => onTogglePublished(p.id)} aria-label={`${p.published ? 'Unpublish' : 'Publish'} ${p.name}`}>{p.published ? <ToggleRight size={28}/> : <ToggleLeft size={28}/>}<span>{p.published ? 'Live' : 'Draft'}</span></button></td></tr>)}</tbody></table></div></div>}{tab === 'Orders' && <div className="admin-card orders-card"><div className="card-head"><div><span className="eyebrow">FULFILMENT</span><h2>Order management</h2></div></div><OrderTable orders={orders.filter(o => `${o.id} ${o.customer}`.toLowerCase().includes(orderSearch.toLowerCase()))} money={money} onSelect={setSelectedOrder}/></div>}{['Customers', 'Analytics', 'Settings'].includes(tab) && <div className="admin-card empty-admin"><span className="eyebrow">TAJ MENNA / {tab.toUpperCase()}</span><h2>{tab} tools are ready for your next decision.</h2><p>This workspace is connected and ready to grow with your store operations.</p></div>}{selectedOrder && <OrderDetails order={selectedOrder} money={money} onClose={() => setSelectedOrder(null)}/>}</div></section> }

function Metric({ label, value, change, icon: Icon }: { label: string; value: string; change: string; icon: typeof CreditCard }) { return <div className="metric"><div className="metric-icon"><Icon size={18}/></div><span>{label}</span><strong>{value}</strong><small><span>↗ {change}</span> vs last week</small></div> }
function OrderTable({ orders, money, onSelect }: { orders: Order[]; money: (n: number) => string; onSelect: (order: Order) => void }) { return <div className="table-scroll"><table><thead><tr><th>Order ID</th><th>Customer</th><th>Total</th><th>Date</th><th>Status</th><th></th></tr></thead><tbody>{orders.map(o => <tr key={o.id}><td><strong>{o.id}</strong></td><td>{o.customer}</td><td>{money(o.total)}</td><td>{o.date}</td><td><span className={`status ${o.status.toLowerCase()}`}>{o.status}</span></td><td><button className="row-action" onClick={() => onSelect(o)} aria-label={`View ${o.id}`}><Eye size={16}/></button></td></tr>)}</tbody></table></div> }
function OrderDetails({ order, money, onClose }: { order: Order; money: (n: number) => string; onClose: () => void }) { return <div className="overlay" onClick={onClose}><div className="order-details" onClick={e => e.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">ORDER DETAILS</span><h2>{order.id}</h2></div><button onClick={onClose} aria-label="Close order details"><X/></button></div><div className="detail-grid"><span>Customer</span><strong>{order.customer}</strong><span>Items purchased</span><strong>{order.items.join(', ')}</strong><span>Shipping address</span><strong>{order.address}</strong><span>Payment method</span><strong>{order.payment}</strong><span>Order total</span><strong>{money(order.total)}</strong></div><button className="dark-button full" onClick={onClose}>Done</button></div></div> }
function downloadOrders(orders: Order[]) { const csv = ['Order ID,Customer,Total,Date,Status', ...orders.map(o => [o.id, o.customer, o.total, o.date, o.status].join(','))].join('\n'); const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); const link = document.createElement('a'); link.href = url; link.download = 'taj-menna-orders.csv'; link.click(); URL.revokeObjectURL(url) }
