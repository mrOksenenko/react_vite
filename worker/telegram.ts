import { products } from '../shared/catalog'

/** Секреты воркера: задаются в Cloudflare, в коде и в git их нет. */
export type TelegramEnv = Env & {
  TELEGRAM_BOT_TOKEN?: string
  TELEGRAM_CHAT_ID?: string
}

export type OrderLine = { id: string; quantity: number }

export type OrderNotice = {
  orderId: string
  total: number
  lines: OrderLine[]
  source: string
  customer?: { name: string; phone: string; address: string }
}

const money = new Intl.NumberFormat('ru-RU')

// Данные покупателя попадают в HTML-сообщение, поэтому экранируем.
function escapeHtml(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function formatOrder(order: OrderNotice) {
  const rows = order.lines.map(({ id, quantity }) => {
    const product = products.find((p) => p.id === id)
    const name = product ? escapeHtml(product.name) : escapeHtml(id)
    const price = product ? ` — ${money.format(product.price * quantity)} ₸` : ''
    return `• ${name} × ${quantity}${price}`
  })

  const lines = [`🛒 <b>Новый заказ ${order.orderId}</b>`, `Источник: ${escapeHtml(order.source)}`, '']
  if (order.customer) {
    lines.push(
      `Имя: ${escapeHtml(order.customer.name)}`,
      `Телефон: ${escapeHtml(order.customer.phone)}`,
      `Адрес: ${escapeHtml(order.customer.address)}`,
      '',
    )
  } else {
    lines.push('Контактов нет: заказ из консультанта, свяжитесь через сайт.', '')
  }
  lines.push(...rows, '', `<b>Итого: ${money.format(order.total)} ₸</b> (с доставкой)`)
  return lines.join('\n')
}

/**
 * Отправляет заказ в группу. Сбой Telegram не должен ломать заказ,
 * поэтому ошибки только пишем в лог (токен в лог не попадает).
 */
export async function sendOrderToTelegram(env: TelegramEnv, order: OrderNotice) {
  const token = env.TELEGRAM_BOT_TOKEN
  const chatId = env.TELEGRAM_CHAT_ID
  if (!token || !chatId) {
    console.warn('Telegram не настроен: нет TELEGRAM_BOT_TOKEN или TELEGRAM_CHAT_ID')
    return
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: formatOrder(order),
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      }),
    })
    if (!response.ok) {
      console.error('Telegram отклонил заказ', order.orderId, response.status, await response.text())
    }
  } catch (cause) {
    console.error('Не удалось отправить заказ в Telegram', order.orderId, String(cause))
  }
}
