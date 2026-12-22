import type { ConsultantResponse, HistoryMessage } from '../shared/consultant'
import type { ConfirmItem, ConfirmedOrder } from '../shared/order'
import type { OrderRequest, OrderResponse, Product } from '../shared/catalog'
import type { PhotoResponse, TranslateResponse } from '../shared/photo'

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

export async function askConsultant(
  question: string,
  history: HistoryMessage[],
): Promise<ConsultantResponse> {
  const response = await fetch('/api/consultant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, history }),
  }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string
    } | null
    throw new Error(body?.error ?? 'Консультант не ответил')
  }
  return response.json()
}

/** Подтверждение черновика: шлём только id и количество, сумму сервер считает сам. */
export async function confirmDraft(items: ConfirmItem[]): Promise<ConfirmedOrder> {
  const response = await fetch('/api/consultant/order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string
    } | null
    throw new Error(body?.error ?? 'Не удалось подтвердить заказ')
  }
  return response.json()
}

async function errorOf(response: Response, fallback: string) {
  const body = (await response.json().catch(() => null)) as {
    error?: string
  } | null
  return new Error(body?.error ?? fallback)
}

/** Русский промпт → английский (Gemma), чтобы показать перевод до генерации. */
export async function translatePrompt(prompt: string): Promise<string> {
  const response = await fetch('/api/photo/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) throw await errorOf(response, 'Не удалось перевести промпт')
  return ((await response.json()) as TranslateResponse).english
}

/** Исходное фото и английский промпт → новая версия фото (FLUX.2 klein). */
export async function generatePhoto(
  source: Blob,
  prompt: string,
): Promise<PhotoResponse> {
  const form = new FormData()
  form.append('image', source, 'source.png')
  form.append('prompt', prompt)

  const response = await fetch('/api/photo', { method: 'POST', body: form }).catch(
    () => {
      throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
    },
  )

  if (!response.ok) throw await errorOf(response, 'Не удалось создать фото')
  return response.json()
}
