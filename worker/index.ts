import { authorize, handleLogin, handleLogout, handleSession } from './auth'
import { handleConsultant } from './consultant'
import { handleOrderConfirm } from './order'
import {
  handleCheck,
  handleDeleteVersion,
  handleImage,
  handlePhoto,
  handleRefine,
  handleTranslate,
  handleVersions,
} from './photo'
import { handleCritique, handleImprove, handleProportions, handleVote } from './tournament'
import {
  MAX_QUANTITY,
  deliveryPrice,
  orderLimitError,
  products,
  type OrderResponse,
} from '../shared/catalog'

function error(message: string, status = 400) {
  return Response.json({ error: message }, { status })
}

function isFilled(value: unknown, maxLength: number): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= maxLength
  )
}

// Цены считаются здесь по каталогу: суммам из браузера доверять нельзя.
function subtotalOf(items: unknown): number | null {
  if (!Array.isArray(items) || items.length === 0) return null
  if (items.length > products.length) return null

  let subtotal = 0
  for (const item of items) {
    const product = products.find((p) => p.id === item?.id)
    const quantity: unknown = item?.quantity
    if (
      !product ||
      typeof quantity !== 'number' ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_QUANTITY
    ) {
      return null
    }
    subtotal += product.price * quantity
  }
  return subtotal
}

async function createOrder(request: Request) {
  let body: Record<string, unknown>
  try {
    body = Object(await request.json())
  } catch {
    return error('Некорректный запрос')
  }

  if (!isFilled(body.name, 100)) return error('Укажите имя')
  if (
    !isFilled(body.phone, 30) ||
    body.phone.replace(/\D/g, '').length < 10
  ) {
    return error('Укажите телефон полностью')
  }
  if (!isFilled(body.address, 300)) return error('Укажите адрес доставки')

  const subtotal = subtotalOf(body.items)
  if (subtotal === null) return error('Проверьте состав корзины')
  const overLimit = orderLimitError(subtotal)
  if (overLimit) return error(overLimit)

  // Демо: заказ проверяется, но пока никуда не сохраняется.
  const order: OrderResponse = {
    orderId: crypto.randomUUID().slice(0, 8).toUpperCase(),
    total: subtotal + deliveryPrice(subtotal),
  }
  return Response.json(order, { status: 201 })
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url)

    if (pathname === '/api/studio/login' && request.method === 'POST') {
      return handleLogin(request, env)
    }

    if (pathname === '/api/studio/logout' && request.method === 'POST') {
      return handleLogout(request)
    }

    if (pathname === '/api/studio/session' && request.method === 'GET') {
      return handleSession(request, env)
    }

    // Всё, что тратит нейроны или показывает версии, только после входа
    if (pathname.startsWith('/api/photo')) {
      const denied = await authorize(request, env)
      if (denied) return denied
    }

    if (pathname === '/api/products' && request.method === 'GET') {
      return Response.json(products)
    }

    if (pathname === '/api/orders' && request.method === 'POST') {
      return createOrder(request)
    }

    if (pathname === '/api/consultant' && request.method === 'POST') {
      return handleConsultant(request, env)
    }

    if (pathname === '/api/consultant/order' && request.method === 'POST') {
      return handleOrderConfirm(request)
    }

    if (pathname === '/api/photo/translate' && request.method === 'POST') {
      return handleTranslate(request, env)
    }

    if (pathname === '/api/photo' && request.method === 'POST') {
      return handlePhoto(request, env)
    }

    if (pathname === '/api/photo/proportions' && request.method === 'POST') {
      return handleProportions(request, env)
    }

    if (pathname === '/api/photo/improve' && request.method === 'POST') {
      return handleImprove(request, env)
    }

    if (pathname === '/api/photo/critique' && request.method === 'POST') {
      return handleCritique(request, env)
    }

    if (pathname === '/api/photo/vote' && request.method === 'POST') {
      return handleVote(request, env)
    }

    if (pathname === '/api/photo/refine' && request.method === 'POST') {
      return handleRefine(request, env)
    }

    if (pathname === '/api/photo/check' && request.method === 'POST') {
      return handleCheck(request, env)
    }

    if (pathname === '/api/photo/versions' && request.method === 'GET') {
      return handleVersions(request, env)
    }

    if (pathname.startsWith('/api/photo/versions/') && request.method === 'DELETE') {
      return handleDeleteVersion(pathname.slice('/api/photo/versions/'.length), request, env)
    }

    if (pathname.startsWith('/api/photo/image/') && request.method === 'GET') {
      return handleImage(pathname.slice('/api/photo/image/'.length), env)
    }

    return error('Не найдено', 404)
  },
} satisfies ExportedHandler<Env>
