import { useMemo, useState } from 'react'
import type { Order, Product } from '../types'

export function useStorefrontSearch(products: Product[], orders: Order[], tab: string, setTab: (tab: string) => void) {
  const [searchQuery, setSearchQuery] = useState('')
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase()
  const isSearching = normalizedSearch.length > 0
  const filteredProducts = useMemo(() => isSearching
    ? products.filter(product => `${product.name} ${product.category} ${product.searchTerms ?? ''}`.toLocaleLowerCase().includes(normalizedSearch))
    : products, [isSearching, normalizedSearch, products])
  const filteredOrders = useMemo(() => isSearching
    ? orders.filter(order => `${order.customer} ${order.phone} ${order.email ?? ''} ${order.id} ${order.status}`.toLocaleLowerCase().includes(normalizedSearch))
    : orders, [isSearching, normalizedSearch, orders])
  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    if (value.trim() && tab !== 'Products' && tab !== 'Orders' && tab !== 'Overview') setTab('Orders')
  }
  return { searchQuery, setSearchQuery, normalizedSearch, isSearching, filteredProducts, filteredOrders, handleSearchChange }
}
