import type { OrderRequest, OrderResponse, Product } from '../shared/catalog'

export async function fetchProducts(): Promise<Product[]> {
  const response = await fetch('/api/products')
  if (!response.ok) throw new Error('Не удалось загрузить каталог')
  return response.json()
}

export async function createOrder(order: OrderRequest): Promise<OrderResponse> {
  const response = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(order),
  }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string
    } | null
    throw new Error(body?.error ?? 'Не удалось оформить заказ')
  }
  return response.json()
}
