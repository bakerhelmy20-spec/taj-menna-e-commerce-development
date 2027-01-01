'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import useSWR, { useSWRConfig } from 'swr'
import { ArrowRight, Camera, Eye, Heart, MapPin, Package, RefreshCw, Trash2, UserRound, RotateCcw } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useCustomerAuthUser } from '@/lib/customer-auth'
import { CustomerOrderDetailsDialog, type CustomerOrder } from '@/components/customer-order-details-dialog'
import { EGYPTIAN_GOVERNORATES } from '@/lib/egyptian-governorates'
import { loadCustomerWishlistIds } from '@/lib/customer-wishlist'
import { readGuestCartItems, writeGuestCartItems, type GuestCartItem } from '@/lib/customer-cart'
import { toast } from 'sonner'
import { getImageUrl } from '@/lib/image-url'
import { useLanguage } from '@/components/language-provider'
import type { AuthChangeEvent } from '@supabase/supabase-js'

type CustomerProfile = { full_name?: string | null; phone?: string | null; email?: string | null; avatar_url?: string | null }
type CustomerAddress = { id: string; label: string; governorate: string; address: string; location_url: string | null; is_default: boolean; created_at: string }
type SavedWishlistProduct = { id: string; name: string; price: number; image: string }
type SavedWishlistProductRow = { id: number | string; title?: string | null; name?: string | null; price: number | string; image_url?: string | null; image_urls?: unknown }

const statusLabel = (value: string | null) => (value || 'Pending').replace(/[_-]+/g, ' ').replace(/\b\w/g, character => character.toUpperCase())

type AccountTab = 'orders' | 'profile' | 'wishlist'

type AccountTabButtonProps = {
  tab: AccountTab
  active: boolean
  label: string
  icon: ReactNode
  onSelect: (tab: AccountTab) => void
}

function AccountTabButton({ tab, active, label, icon, onSelect }: AccountTabButtonProps) {
  return (
    <button type="button" className={`customer-account-nav-item${active ? ' active' : ''}`} aria-pressed={active} onClick={() => onSelect(tab)}>
      {icon}
      {label}
    </button>
  )
}

const ACCOUNT_TABS: { id: AccountTab; label: string; icon: ReactNode }[] = [
  { id: 'orders', label: 'Your orders', icon: <Package aria-hidden="true" /> },
  { id: 'profile', label: 'Your profile', icon: <UserRound aria-hidden="true" /> },
  { id: 'wishlist', label: 'Your wishlist', icon: <Heart aria-hidden="true" /> },
]

export function CustomerAccountPage() {
  const { isArabic } = useLanguage()
  const tx = (en: string, ar: string) => isArabic ? ar : en
  const router = useRouter()
  const { mutate: mutateCache } = useSWRConfig()
  const { user, isLoading: authLoading } = useCustomerAuthUser()
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(null)
  const closeOrderDetails = useCallback(() => setSelectedOrder(null), [])
  const reorder = useCallback(async (order: CustomerOrder) => {
    if (!supabase) return
    const { data: lines, error } = await supabase.from('order_items').select('product_id,quantity,selected_color,color').eq('order_id', order.id)
    if (error || !lines?.length) {
      toast.error('This order has no items available to reorder.')
      return
    }
    const productIds = lines.map((line: { product_id: number | string | null }) => line.product_id).filter(Boolean)
    const { data: products } = await supabase.from('products').select('id,stock').in('id', productIds)
    const productRows = (products ?? []) as Array<{ id: number | string; stock: number | null }>
    const stockById = new Map<string, number | null>(productRows.map(product => [String(product.id), typeof product.stock === 'number' ? product.stock : null]))
    const cart = readGuestCartItems()
    let added = 0
    for (const line of lines as Array<{ product_id: number | string | null; quantity: number | string | null; selected_color?: string | null; color?: string | null }>) {
      const id = Number(line.product_id)
      if (!Number.isFinite(id)) continue
      const color = String(line.selected_color || line.color || '')
      const stock = stockById.get(String(line.product_id))
      const existing = cart.find(item => item.id === id && (item.selectedColor || '') === color)
      const requested = (existing?.quantity ?? 0) + Math.max(1, Number(line.quantity) || 1)
      const quantity = stock === null || stock === undefined ? requested : Math.min(requested, Math.max(0, stock))
      if (quantity < 1) continue
      if (existing) existing.quantity = quantity
      else cart.push({ id, quantity, selectedColor: color } satisfies GuestCartItem)
      added += 1
    }
    writeGuestCartItems(cart)
    if (!added) {
      toast.error('The items in this order are currently out of stock.')
      return
    }
    toast.success('Items added to your cart.')
    router.push('/')
  }, [router])
  const [activeTab, setActiveTab] = useState<AccountTab>('orders')
  const accountTabs = ACCOUNT_TABS.map(tab => ({
    ...tab,
    label: tx(tab.label, tab.id === 'orders' ? 'طلباتك' : tab.id === 'profile' ? 'ملفك الشخصي' : 'مفضلتك'),
  }))
  const { data: profile, mutate: mutateProfile } = useSWR<CustomerProfile | null>(user && supabase ? ['customer-profile', user.id] : null, async () => {
    const { data, error } = await supabase!.from('profiles').select('full_name,phone,email,avatar_url').eq('id', user!.id).maybeSingle()
    if (error) throw error
    return data
  })
  const { data: addresses, error: addressError, isLoading: addressesLoading, mutate: mutateAddresses } = useSWR<CustomerAddress[]>(user && supabase ? ['customer-addresses', user.id] : null, async () => {
    const { data, error } = await supabase!.from('customer_addresses').select('id,label,governorate,address,location_url,is_default,created_at').eq('user_id', user!.id).order('is_default', { ascending: false }).order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as CustomerAddress[]
  })
  const { data: orders, error: orderError, isLoading: ordersLoading, mutate } = useSWR<CustomerOrder[]>(user && supabase ? ['customer-orders', user.id] : null, async () => {
    const { data, error } = await supabase!.from('orders')
      .select('id,order_number,status,created_at,payment_method,total_amount,final_total,subtotal_amount,shipping_fee,shipping_cost,discount_amount,coupon_code,delivery_address,city,customer_name,customer_email,customer_phone')
      .eq('user_id', user!.id)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as CustomerOrder[]
  })
  const { data: wishlistProducts, error: wishlistError, isLoading: wishlistLoading, mutate: mutateWishlist } = useSWR<SavedWishlistProduct[]>(user && supabase ? ['customer-wishlist-products', user.id] : null, async () => {
    const productIds = await loadCustomerWishlistIds(user!.id)
    if (!productIds.length) return []

    let { data, error } = await supabase!.from('products')
      .select('id,title,name,price,image_url,image_urls,is_published')
      .in('id', productIds)
      .eq('is_published', true)
    if (error && /column .*name does not exist/i.test(error.message)) {
      const result = await supabase!.from('products')
        .select('id,title,price,image_url,image_urls,is_published')
        .in('id', productIds)
        .eq('is_published', true)
      data = result.data
      error = result.error
    }
    if (error) throw error

    const productsById = new Map(((data ?? []) as SavedWishlistProductRow[]).map(row => {
      const productId = String(row.id)
      return [productId, {
        id: productId,
        name: row.title?.trim() || row.name?.trim() || 'Untitled product',
        price: Number(row.price),
        image: getImageUrl(row),
      } satisfies SavedWishlistProduct]
    }))
    return productIds.map(productId => productsById.get(productId)).filter((product): product is SavedWishlistProduct => Boolean(product))
  })
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [profileBusy, setProfileBusy] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [profileMessage, setProfileMessage] = useState('')
  const [wishlistMessage, setWishlistMessage] = useState('')
  const [removingWishlistId, setRemovingWishlistId] = useState<string | null>(null)
  const [addressFormOpen, setAddressFormOpen] = useState(false)
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null)
  const [addressLabel, setAddressLabel] = useState('Home')
  const [customAddressLabel, setCustomAddressLabel] = useState('')
  const [addressGovernorate, setAddressGovernorate] = useState('')
  const [streetAddress, setStreetAddress] = useState('')
  const [addressLocationUrl, setAddressLocationUrl] = useState('')
  const [addressDefault, setAddressDefault] = useState(false)
  const [addressMessage, setAddressMessage] = useState('')
  const [addressBusy, setAddressBusy] = useState(false)
  const [password, setPassword] = useState('')
  const [passwordMessage, setPasswordMessage] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [recoveryNotice, setRecoveryNotice] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const initialMetadataSync = useRef<string | null>(null)

  useEffect(() => {
    setFullName(profile?.full_name || String(user?.user_metadata?.full_name ?? ''))
    setPhone(profile?.phone || String(user?.user_metadata?.phone ?? ''))
  }, [profile, user])

  useEffect(() => {
    if (!supabase) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event: AuthChangeEvent) => {
      if (event === 'PASSWORD_RECOVERY') setRecoveryNotice(true)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!user || !supabase || profile === undefined || addresses === undefined || initialMetadataSync.current === user.id) return
    initialMetadataSync.current = user.id
    const metadataName = String(user.user_metadata?.full_name ?? '')
    const metadataPhone = String(user.user_metadata?.phone ?? '')
    const metadataGovernorate = String(user.user_metadata?.governorate ?? '')
    const metadataAddress = String(user.user_metadata?.address ?? '')
    void (async () => {
      if ((!profile?.full_name && metadataName) || (!profile?.phone && metadataPhone) || (!profile && user.email)) {
        const { error } = await supabase!.from('profiles').upsert({
          id: user.id,
          email: user.email || '',
          full_name: profile?.full_name || metadataName,
          phone: profile?.phone || metadataPhone,
        }, { onConflict: 'id' })
        if (error) setProfileMessage('We could not finish setting up your profile. Please try saving your profile details.')
        else await mutateProfile()
      }
      if (addresses.length === 0 && (metadataGovernorate || metadataAddress)) {
        const { error } = await supabase!.from('customer_addresses').insert({
          user_id: user.id,
          label: 'Home',
          governorate: metadataGovernorate,
          address: metadataAddress,
          is_default: true,
        })
        if (error) setAddressMessage('We could not save the delivery address from sign up. Please add it below.')
        else await mutateAddresses()
      }
    })()
  }, [user, profile, addresses, mutateProfile, mutateAddresses])

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !user) return
    setProfileBusy(true)
    setProfileMessage('')
    const { error: profileError } = await supabase.from('profiles').upsert({
      id: user.id,
      email: user.email || '',
      full_name: fullName.trim(),
      phone: phone.trim(),
    }, { onConflict: 'id' })
    if (profileError) {
      setProfileMessage('We could not save your profile. Please try again.')
      setProfileBusy(false)
      return
    }
    const { error: authError } = await supabase.auth.updateUser({ data: { full_name: fullName.trim(), phone: phone.trim() } })
    if (authError) {
      setProfileMessage('Your profile was saved, but account metadata could not be updated. Please try again.')
      setProfileBusy(false)
      await mutateProfile()
      return
    }
    await mutateProfile()
    setProfileMessage('Your profile has been updated.')
    setProfileBusy(false)
  }

  const uploadAvatar = async (file: File | undefined) => {
    if (!file || !supabase || !user) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024) {
      setProfileMessage('Choose a JPG, PNG, or WEBP image up to 4 MB.')
      return
    }
    setAvatarBusy(true)
    setProfileMessage('')
    try {
      const formData = new FormData()
      formData.append('image', file)
      const response = await fetch('/api/upload-receipt', { method: 'POST', body: formData })
      const result = await response.json() as { data?: { url?: string }; error?: string }
      const avatarUrl = result.data?.url
      if (!response.ok || !avatarUrl) throw new Error(result.error || 'The photo could not be uploaded.')
      const { error: profileError } = await supabase.from('profiles').upsert({
        id: user.id,
        email: user.email || '',
        full_name: profile?.full_name || String(user.user_metadata?.full_name ?? ''),
        phone: profile?.phone || String(user.user_metadata?.phone ?? ''),
        avatar_url: avatarUrl,
      }, { onConflict: 'id' })
      if (profileError) throw new Error('The photo uploaded, but your profile could not be updated.')
      await mutateProfile()
      const { error: authError } = await supabase.auth.updateUser({ data: { avatar_url: avatarUrl } })
      if (authError) throw new Error('The photo was saved to your profile, but account metadata could not be updated.')
      setProfileMessage('Your profile photo has been updated.')
    } catch (error) {
      setProfileMessage(error instanceof Error ? error.message : 'The photo could not be uploaded.')
    } finally {
      setAvatarBusy(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const resetAddressForm = () => {
    setEditingAddressId(null)
    setAddressLabel('Home')
    setCustomAddressLabel('')
    setAddressGovernorate('')
    setStreetAddress('')
    setAddressLocationUrl('')
    setAddressDefault(false)
    setAddressFormOpen(false)
  }

  const editAddress = (address: CustomerAddress) => {
    setEditingAddressId(address.id)
    setAddressLabel(address.label === 'Home' || address.label === 'Work' ? address.label : 'Custom')
    setCustomAddressLabel(address.label === 'Home' || address.label === 'Work' ? '' : address.label)
    setAddressGovernorate(address.governorate)
    setStreetAddress(address.address)
    setAddressLocationUrl(address.location_url || '')
    setAddressDefault(address.is_default)
    setAddressFormOpen(true)
    setAddressMessage('')
  }

  const saveAddress = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !user) return
    const label = addressLabel === 'Custom' ? customAddressLabel.trim() : addressLabel
    if (!label) { setAddressMessage('Enter a label for this address.'); return }
    setAddressBusy(true)
    setAddressMessage('')
    if (addressDefault) {
      const { error } = await supabase.from('customer_addresses').update({ is_default: false }).eq('user_id', user.id)
      if (error) { setAddressMessage('We could not update your default address. Please try again.'); setAddressBusy(false); return }
    }
    const values = { label, governorate: addressGovernorate, address: streetAddress.trim(), location_url: addressLocationUrl.trim() || null, is_default: addressDefault }
    const result = editingAddressId
      ? await supabase.from('customer_addresses').update(values).eq('id', editingAddressId).eq('user_id', user.id)
      : await supabase.from('customer_addresses').insert({ ...values, user_id: user.id })
    if (result.error) {
      setAddressMessage('We could not save this address. Please try again.')
      setAddressBusy(false)
      return
    }
    await mutateAddresses()
    resetAddressForm()
    setAddressMessage('Address saved.')
    setAddressBusy(false)
  }

  const setDefaultAddress = async (addressId: string) => {
    if (!supabase || !user) return
    setAddressMessage('')
    const { error: clearError } = await supabase.from('customer_addresses').update({ is_default: false }).eq('user_id', user.id)
    if (clearError) { setAddressMessage('We could not change your default address. Please try again.'); return }
    const { error } = await supabase.from('customer_addresses').update({ is_default: true }).eq('id', addressId).eq('user_id', user.id)
    if (error) { setAddressMessage('We could not change your default address. Please try again.'); return }
    await mutateAddresses()
    setAddressMessage('Default address updated.')
  }

  const deleteAddress = async (addressId: string) => {
    if (!supabase || !user || !window.confirm('Delete this saved address?')) return
    const { error } = await supabase.from('customer_addresses').delete().eq('id', addressId).eq('user_id', user.id)
    if (error) { setAddressMessage('We could not delete this address. Please try again.'); return }
    await mutateAddresses()
    setAddressMessage('Address deleted.')
  }

  const changePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    if (password.length < 8) { setPasswordMessage('Choose a password with at least 8 characters.'); return }
    setPasswordBusy(true)
    setPasswordMessage('')
    const { error } = await supabase.auth.updateUser({ password })
    if (error) setPasswordMessage('We could not update your password. Please try again.')
    else {
      setPassword('')
      setRecoveryNotice(false)
      setPasswordMessage('Your password has been updated.')
    }
    setPasswordBusy(false)
  }

  const signOut = async () => {
    await supabase?.auth.signOut()
    router.replace('/')
    router.refresh()
  }

  const removeWishlistProduct = async (productId: string) => {
    if (!supabase || !user || removingWishlistId !== null) return
    setRemovingWishlistId(productId)
    setWishlistMessage('')
    try {
      await mutateWishlist(current => (current ?? []).filter(product => product.id !== productId), { revalidate: false })
      await mutateCache<string[]>(['customer-wishlist-ids', user.id], current => (current ?? []).filter(id => id !== productId), { revalidate: false })
      const { error } = await supabase.from('wishlist_items')
        .delete()
        .eq('user_id', user.id)
        .eq('product_id', productId)
      if (error) throw error
      setWishlistMessage('Item removed from your saved items.')
    } catch (error) {
      console.error('[Taj Menna] Saved item could not be removed:', error)
      setWishlistMessage('We could not remove this item. Please try again.')
      await mutateCache<string[]>(['customer-wishlist-ids', user.id], current => current?.includes(productId) ? current : [...(current ?? []), productId], { revalidate: false })
      try {
        await mutateWishlist()
      } catch (refreshError) {
        console.error('[Taj Menna] Saved items could not be refreshed:', refreshError)
      }
    } finally {
      setRemovingWishlistId(null)
    }
  }

  const addWishlistProductToBag = (productId: string) => {
    router.push(`/?addToBag=${encodeURIComponent(String(productId))}`)
  }

  if (authLoading) return <main className="admin-login-page"><p role="status">Loading your account…</p></main>
  if (!user) return <main className="admin-login-page"><section className="admin-login-card"><span className="eyebrow">TAJ MENNA · YOUR ACCOUNT</span><h1>Sign in to continue</h1><p>Your account is required to view your order history.</p><Link className="dark-button full" href="/login">Sign in <ArrowRight aria-hidden="true" /></Link></section></main>

  const name = profile?.full_name || String(user.user_metadata?.full_name ?? '') || user.email || 'Customer'
  const displayName = profile?.full_name || String(user.user_metadata?.full_name ?? '')
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'BH'
  const avatarUrl = profile?.avatar_url || String(user.user_metadata?.avatar_url ?? '')

  return (
    <main className="info-page customer-account-page">
      <header className="info-header"><Link href="/" className="info-back">TAJ MENNA</Link><button className="text-link" type="button" onClick={() => void signOut()}>{tx('Sign out', 'تسجيل الخروج')}</button></header>
      <section className="customer-account-intro">
        <span className="eyebrow">TAJ MENNA · YOUR ACCOUNT</span>
        <div className="customer-welcome-row"><div className="customer-avatar customer-avatar-large">{avatarUrl ? <img src={avatarUrl} alt="" /> : <span>{initials}</span>}</div><h1>Welcome back, {name.split(' ')[0]}</h1></div>
        <p>{tx('Manage your details and follow your orders from dispatch to delivery.', 'إدارة بياناتك ومتابعة طلباتك من التجهيز حتى التوصيل.')}</p>
      </section>

      <nav className="customer-account-mobile-tabs" aria-label={tx('Account sections', 'أقسام الحساب')}>
        {accountTabs.map(tab => (
          <AccountTabButton key={tab.id} tab={tab.id} active={activeTab === tab.id} label={tab.label} icon={tab.icon} onSelect={setActiveTab} />
        ))}
      </nav>

      <div className="customer-account-layout">
        <nav className="customer-account-sidebar" aria-label="Account sections">
          {accountTabs.map(tab => (
            <AccountTabButton key={tab.id} tab={tab.id} active={activeTab === tab.id} label={tab.label} icon={tab.icon} onSelect={setActiveTab} />
          ))}
        </nav>
        <div className="customer-account-content">
          {activeTab === 'profile' && (
            <section className="customer-account-card" aria-labelledby="account-profile-title">
          <div className="customer-account-card-heading"><UserRound aria-hidden="true" /><div><span className="eyebrow">{tx('ACCOUNT DETAILS', 'بيانات الحساب')}</span><h2 id="account-profile-title">{tx('Your profile', 'ملفك الشخصي')}</h2></div></div>
          <div className="customer-profile-avatar-row"><div className="customer-avatar">{avatarUrl ? <img src={avatarUrl} alt={`${name}'s profile`} /> : <span>{initials}</span>}</div><div><strong>{name}</strong><span>{profile?.email || user.email || '—'}</span></div><input ref={fileInputRef} className="customer-avatar-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => void uploadAvatar(event.target.files?.[0])} /><button className="customer-secondary-button" type="button" disabled={avatarBusy} onClick={() => fileInputRef.current?.click()}><Camera aria-hidden="true" />{avatarBusy ? 'Uploading…' : 'Change photo'}</button></div>
          <form className="customer-account-form" onSubmit={saveProfile}>
             <label>{tx('Full name', 'الاسم الكامل')}<input autoComplete="name" required value={fullName} onChange={event => setFullName(event.target.value)} /></label>
             <label>{tx('Phone number', 'رقم الهاتف')}<input type="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} /></label>
            <p className="customer-account-readonly"><span>Email</span><strong>{profile?.email || user.email || '—'}</strong></p>
            <button className="dark-button full" disabled={profileBusy}>{profileBusy ? 'Saving…' : 'Save profile'}</button>
            {profileMessage && <p className="customer-account-message" role="status">{profileMessage}</p>}
          </form>
        </section>
        )}
        {activeTab === 'profile' && (
          <section className="customer-account-card customer-addresses-card" aria-labelledby="customer-addresses-title">
           <div className="customer-account-card-heading"><MapPin aria-hidden="true" /><div><span className="eyebrow">{tx('DELIVERY DETAILS', 'تفاصيل التوصيل')}</span><h2 id="customer-addresses-title">{tx('Saved Addresses', 'العناوين المحفوظة')}</h2></div><button className="customer-secondary-button" type="button" onClick={() => { resetAddressForm(); setAddressFormOpen(true); setAddressMessage('') }}><span aria-hidden="true">+</span> {tx('Add address', 'إضافة عنوان')}</button></div>
          {addressError && <p className="customer-account-message customer-account-error" role="alert">We couldn&apos;t load your saved addresses. Please refresh the page.</p>}
          {addressesLoading && <p className="customer-order-state" role="status">Loading your addresses…</p>}
           {!addressesLoading && !addressError && !addresses?.length && <p className="customer-order-state">{tx('No saved addresses yet. Add one for faster checkout.', 'لا توجد عناوين محفوظة بعد. أضف عنوانًا لإتمام الطلب أسرع.')}</p>}
          {!!addresses?.length && <ul className="customer-address-list">{addresses.map(address => <li className="customer-address-item" key={address.id}><div className="customer-address-top"><strong>{address.label}</strong>{address.is_default && <span className="customer-address-default">Default</span>}</div><p>{address.address}{address.governorate ? `, ${address.governorate}` : ''}</p>{address.location_url && <a href={address.location_url} target="_blank" rel="noreferrer">View map</a>}<div className="customer-address-actions"><button type="button" onClick={() => editAddress(address)}>Edit</button>{!address.is_default && <button type="button" onClick={() => void setDefaultAddress(address.id)}>Set as default</button>}<button type="button" onClick={() => void deleteAddress(address.id)}><Trash2 aria-hidden="true" /> Delete</button></div></li>)}</ul>}
          {addressFormOpen && <form className="customer-account-form customer-address-form" onSubmit={saveAddress}><h3>{editingAddressId ? 'Edit address' : 'Add address'}</h3><label>Label<select value={addressLabel} onChange={event => setAddressLabel(event.target.value)}><option>Home</option><option>Work</option><option value="Custom">Custom</option></select></label>{addressLabel === 'Custom' && <label>Custom label<input required value={customAddressLabel} onChange={event => setCustomAddressLabel(event.target.value)} placeholder="e.g. Parents&apos; home" /></label>}<label>Governorate<select required value={addressGovernorate} onChange={event => setAddressGovernorate(event.target.value)}><option value="">Select a governorate</option>{EGYPTIAN_GOVERNORATES.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label><label>Street / building address<input required autoComplete="street-address" value={streetAddress} onChange={event => setStreetAddress(event.target.value)} /></label><label>Google Maps link (optional)<input type="url" value={addressLocationUrl} onChange={event => setAddressLocationUrl(event.target.value)} /></label><label className="customer-checkbox-label"><input type="checkbox" checked={addressDefault} onChange={event => setAddressDefault(event.target.checked)} /> Set as default</label>{addressMessage && <p className="customer-account-message" role="status">{addressMessage}</p>}<div className="customer-address-form-actions"><button className="dark-button" disabled={addressBusy}>{addressBusy ? 'Saving…' : 'Save address'}</button><button className="customer-secondary-button" type="button" onClick={resetAddressForm}>Cancel</button></div></form>}
          {!addressFormOpen && addressMessage && <p className="customer-account-message" role="status">{addressMessage}</p>}
        </section>
        )}
        {activeTab === 'wishlist' && (
          <section className="customer-account-card customer-wishlist-card" aria-labelledby="customer-wishlist-title">
          <div className="customer-account-card-heading"><Heart aria-hidden="true" /><div><span className="eyebrow">WISHLIST · SAVED ITEMS</span><h2 id="customer-wishlist-title">Your wishlist</h2></div><button className="customer-refresh" type="button" onClick={() => void mutateWishlist()} aria-label="Refresh wishlist"><RefreshCw aria-hidden="true" /></button></div>
          {wishlistLoading && <p className="customer-order-state" role="status">Loading your saved items…</p>}
          {wishlistError && <p className="customer-account-message customer-account-error" role="alert">We couldn&apos;t load your wishlist. Please try again.</p>}
          {wishlistMessage && <p className={`customer-account-message${wishlistMessage.startsWith('We could not') ? ' customer-account-error' : ''}`} role="status">{wishlistMessage}</p>}
           {!wishlistLoading && !wishlistError && !wishlistProducts?.length && <div className="customer-empty-orders"><Heart aria-hidden="true" /><p>{tx('Your saved products will appear here.', 'ستظهر منتجاتك المحفوظة هنا.')}</p><Link href="/" className="text-link">{tx('Explore the collection', 'تصفح التشكيلة')} <ArrowRight aria-hidden="true" /></Link></div>}
          {!!wishlistProducts?.length && <ul className="customer-wishlist-list">{wishlistProducts.map(product => <li className="customer-wishlist-item" key={product.id}>
            {product.image ? <img src={product.image} alt={product.name} loading="lazy" /> : <span className="customer-wishlist-image-placeholder" aria-hidden="true"><Package /></span>}
            <div className="customer-wishlist-product">
              <h3>{product.name}</h3>
              <strong>{Number.isFinite(product.price) ? `${product.price.toLocaleString('en-EG')} EGP` : 'Price unavailable'}</strong>
              <div className="customer-wishlist-actions">
                <button className="customer-wishlist-add" type="button" onClick={() => addWishlistProductToBag(product.id)}>Add to Bag</button>
                <button className="customer-wishlist-remove" type="button" disabled={removingWishlistId !== null} onClick={() => void removeWishlistProduct(product.id)}>{removingWishlistId === product.id ? 'Removing…' : 'Remove'}</button>
              </div>
            </div>
          </li>)}</ul>}
          </section>
        )}
           {activeTab === 'profile' && (
          <section className="customer-account-card" aria-labelledby="customer-password-title">
          <div className="customer-account-card-heading"><UserRound aria-hidden="true" /><div><span className="eyebrow">SECURITY</span><h2 id="customer-password-title">Change Password</h2></div></div>
           {recoveryNotice && <p className="customer-account-message" role="status">{tx('Choose a new password to finish resetting your account.', 'اختر كلمة مرور جديدة لإكمال إعادة ضبط حسابك.')}</p>}
          <form className="customer-account-form" onSubmit={changePassword}><label>New password<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={event => setPassword(event.target.value)} /></label><button className="dark-button full" disabled={passwordBusy}>{passwordBusy ? 'Updating…' : 'Update password'}</button>{passwordMessage && <p className="customer-account-message" role="status">{passwordMessage}</p>}</form>
        </section>
        )}
        {activeTab === 'orders' && (
          <section className="customer-account-card customer-orders-card" aria-labelledby="customer-orders-title">
           <div className="customer-account-card-heading"><Package aria-hidden="true" /><div><span className="eyebrow">{tx('ORDER HISTORY', 'سجل الطلبات')}</span><h2 id="customer-orders-title">{tx('Your orders', 'طلباتك')}</h2></div><button className="customer-refresh" type="button" onClick={() => void mutate()} aria-label={tx('Refresh orders', 'تحديث الطلبات')}><RefreshCw aria-hidden="true" /></button></div>
          {ordersLoading && <p className="customer-order-state" role="status">Loading your orders…</p>}
          {orderError && <p className="customer-order-state" role="alert">We couldn&apos;t load your orders. Please try again.</p>}
           {!ordersLoading && !orderError && (!orders || orders.length === 0) && <div className="customer-empty-orders"><Package aria-hidden="true" /><p>{tx('Your order history will appear here after checkout.', 'سيظهر سجل طلباتك هنا بعد إتمام الطلب.')}</p><Link href="/" className="text-link">{tx('Explore the collection', 'تصفح التشكيلة')} <ArrowRight aria-hidden="true" /></Link></div>}
          {!!orders?.length && <ol className="customer-order-list">{orders.map(order => <li key={order.id} className="customer-order-item">
            <div className="customer-order-top"><div><div className="customer-order-number-row"><span className="customer-order-number">{order.order_number}</span><button className="customer-order-view" type="button" onClick={() => setSelectedOrder(order)} aria-label={`View details for order ${order.order_number}`}><Eye aria-hidden="true" /></button></div><time dateTime={order.created_at}>{new Date(order.created_at).toLocaleDateString('en-EG', { day: 'numeric', month: 'long', year: 'numeric' })}</time></div><span className={`customer-order-status customer-order-status-${(order.status || 'pending').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{statusLabel(order.status)}</span></div>
            <div className="customer-order-bottom"><span>{order.payment_method || 'Cash on delivery'}</span><strong>{Number(order.total_amount).toLocaleString('en-EG')} EGP</strong><button className="customer-order-reorder" type="button" onClick={() => void reorder(order)}><RotateCcw aria-hidden="true" /> Reorder / إعادة الطلب</button></div>
          </li>)}</ol>}
          </section>
        )}
        </div>
      </div>
       <Link className="customer-account-back" href="/">{tx('Continue shopping', 'متابعة التسوق')} <ArrowRight aria-hidden="true" /></Link>
      <CustomerOrderDetailsDialog order={selectedOrder} onClose={closeOrderDetails} />
    </main>
  )
}
