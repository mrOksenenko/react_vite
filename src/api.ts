import type { ConsultantResponse, HistoryMessage } from '../shared/consultant'
import type { ConfirmItem, ConfirmedOrder } from '../shared/order'
import type { OrderRequest, OrderResponse, Product } from '../shared/catalog'
import type {
  CritiqueResponse,
  ImproveResponse,
  PhotoCheckResponse,
  PhotoVersion,
  ProportionsResponse,
  RefineResponse,
  TranslateResponse,
  VoteResponse,
} from '../shared/photo'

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

/** Сервер ответил 401: у браузера нет входа в студию. */
export class UnauthorizedError extends Error {
  constructor() {
    super('Нужен вход в студию')
  }
}

async function errorOf(response: Response, fallback: string) {
  if (response.status === 401) return new UnauthorizedError()
  const body = (await response.json().catch(() => null)) as {
    error?: string
  } | null
  return new Error(body?.error ?? fallback)
}

/** Русский промпт → английский (Gemma), чтобы показать перевод до генерации. */
export async function translatePrompt(prompt: string, productId: string): Promise<string> {
  const response = await fetch('/api/photo/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // productId нужен переводчику, чтобы не путать многозначные слова («пика» — не кирка)
    body: JSON.stringify({ prompt, productId }),
  }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) throw await errorOf(response, 'Не удалось перевести промпт')
  return ((await response.json()) as TranslateResponse).english
}

/** Исходное фото и английский промпт → новая версия, уже сохранённая в KV. */
export async function generatePhoto(input: {
  source: Blob
  productId: string
  prompt: string
  english: string
  /** Номер, который страница хочет дать версии (список в KV отстаёт, подряд идущие версии путаются) */
  number: number
}): Promise<PhotoVersion> {
  const form = new FormData()
  form.append('image', input.source, 'source.png')
  form.append('productId', input.productId)
  form.append('number', String(input.number))
  form.append('promptRu', input.prompt)
  form.append('prompt', input.english)

  const response = await fetch('/api/photo', { method: 'POST', body: form }).catch(
    () => {
      throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
    },
  )

  if (!response.ok) throw await errorOf(response, 'Не удалось создать фото')
  return response.json()
}

/** Вопрос с ответом «нет» → строка для конца промпта (по-русски и по-английски) или отказ: «нет» касается того, что просили. */
export async function refinePrompt(input: {
  originalRu: string
  productId: string
  promptRu: string
  english: string
  question: string
  reason: string
}): Promise<RefineResponse> {
  const response = await fetch('/api/photo/refine', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) throw await errorOf(response, 'Не удалось дописать строку в промпт')
  return response.json()
}

/** Исходное фото + сохранённая версия → ответы «да»/«нет» на вопросы из worker/photo-questions.ts. */
export async function checkPhoto(input: {
  source: Blob
  versionId: string
  prompt: string
}): Promise<PhotoCheckResponse> {
  const form = new FormData()
  form.append('source', input.source, 'source.png')
  form.append('versionId', input.versionId)
  form.append('prompt', input.prompt)

  const response = await fetch('/api/photo/check', { method: 'POST', body: form }).catch(
    () => {
      throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
    },
  )

  if (!response.ok) throw await errorOf(response, 'Не удалось проверить версию')
  return response.json()
}

/** Сохранённые версии товара, новые первыми. */
export async function fetchPhotoVersions(productId: string): Promise<PhotoVersion[]> {
  const response = await fetch(
    `/api/photo/versions?productId=${encodeURIComponent(productId)}`,
  ).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) throw await errorOf(response, 'Не удалось загрузить версии')
  return response.json()
}

/** Удалить сохранённую версию (описание и картинку). */
export async function deletePhotoVersion(input: {
  id: string
  productId: string
  createdAt: number
}): Promise<void> {
  const query = `productId=${encodeURIComponent(input.productId)}&createdAt=${input.createdAt}`
  const response = await fetch(`/api/photo/versions/${encodeURIComponent(input.id)}?${query}`, {
    method: 'DELETE',
  }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) throw await errorOf(response, 'Не удалось удалить версию')
}

/** Есть ли у браузера вход в студию. */
export async function hasStudioSession(): Promise<boolean> {
  const response = await fetch('/api/studio/session')
  if (!response.ok) return false
  return ((await response.json()) as { authenticated: boolean }).authenticated
}

export async function studioLogin(secret: string): Promise<void> {
  const response = await fetch('/api/studio/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret }),
  }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (response.status === 401) throw new Error('Неверный секрет')
  if (!response.ok) throw await errorOf(response, 'Не удалось войти')
}

export async function studioLogout(): Promise<void> {
  await fetch('/api/studio/logout', { method: 'POST' }).catch(() => undefined)
}

/** Ветка Б турнира: ИИ правит промпт до генерации (по-русски и по-английски). */
/** Реальный размер товара из каталога и просьбы, или вопрос владельцу, если размер определить нельзя. */
export async function checkProportions(input: {
  prompt: string
  productId: string
  /** Ответ владельца на вопрос (второй заход) */
  answer?: string
}): Promise<ProportionsResponse> {
  const response = await fetch('/api/photo/proportions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) throw await errorOf(response, 'Не удалось определить пропорции')
  return response.json()
}

export async function improvePrompt(
  prompt: string,
  productId: string,
  size?: string,
): Promise<ImproveResponse> {
  const response = await fetch('/api/photo/improve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, productId, size }),
  }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) throw await errorOf(response, 'Не удалось поправить промпт')
  return response.json()
}

/** Шаг ветки турнира: ИИ смотрит на сохранённую версию, называет проблему и пишет строку для промпта. */
export async function critiquePhoto(input: {
  source: Blob
  versionId: string
  productId: string
  originalRu: string
  promptRu: string
  english: string
  /** Реальный размер товара (если известен) */
  size?: string
}): Promise<CritiqueResponse> {
  const form = new FormData()
  form.append('source', input.source, 'source.png')
  form.append('versionId', input.versionId)
  form.append('productId', input.productId)
  form.append('originalRu', input.originalRu)
  form.append('promptRu', input.promptRu)
  form.append('english', input.english)
  if (input.size) form.append('size', input.size)

  const response = await fetch('/api/photo/critique', { method: 'POST', body: form }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) throw await errorOf(response, 'Не удалось разобрать картинку')
  return response.json()
}

/** Голос одной модели (из VOTE_MODELS) по сводной картинке всех вариантов. */
export async function votePhoto(input: {
  sheet: Blob
  model: string
  numbers: number[]
  request: string
  size?: string
}): Promise<VoteResponse> {
  const form = new FormData()
  form.append('sheet', input.sheet, 'sheet.jpg')
  form.append('model', input.model)
  form.append('numbers', input.numbers.join(','))
  form.append('request', input.request)
  if (input.size) form.append('size', input.size)

  const response = await fetch('/api/photo/vote', { method: 'POST', body: form }).catch(() => {
    throw new Error('Нет связи с сервером. Попробуйте ещё раз.')
  })

  if (!response.ok) throw await errorOf(response, 'Модель не смогла проголосовать')
  return response.json()
}
