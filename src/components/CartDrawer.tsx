import { useEffect, useRef, useState, type ComponentProps } from 'react'
import {
  FREE_DELIVERY_FROM,
  deliveryPrice,
  type OrderResponse,
  type Product,
} from '../../shared/catalog'
import { createOrder } from '../api'
import { formatPrice } from '../format'
import { QuantityControl } from './QuantityControl'
import { ToyArt } from './ToyArt'

export interface CartLine {
  product: Product
  quantity: number
}

interface Props {
  open: boolean
  lines: CartLine[]
  onClose: () => void
  onQuantityChange: (id: string, quantity: number) => void
  onOrdered: () => void
}

export function CartDrawer({
  open,
  lines,
  onClose,
  onQuantityChange,
  onOrdered,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [checkout, setCheckout] = useState(false)
  const [order, setOrder] = useState<OrderResponse | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) dialog.current?.showModal()
    else dialog.current?.close()
  }, [open])

  const subtotal = lines.reduce(
    (sum, line) => sum + line.product.price * line.quantity,
    0,
  )
  const delivery = deliveryPrice(subtotal)

  function handleClose() {
    setCheckout(false)
    setOrder(null)
    setError('')
    onClose()
  }

  const handleSubmit: ComponentProps<'form'>['onSubmit'] = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setSending(true)
    setError('')
    try {
      const created = await createOrder({
        name: String(form.get('name')),
        phone: String(form.get('phone')),
        address: String(form.get('address')),
        items: lines.map((line) => ({
          id: line.product.id,
          quantity: line.quantity,
        })),
      })
      setOrder(created)
      onOrdered()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Что-то пошло не так')
    } finally {
      setSending(false)
    }
  }

  const title = order ? 'Спасибо!' : checkout ? 'Оформление' : 'Корзина'

  return (
    <dialog
      ref={dialog}
      className="drawer"
      aria-labelledby="drawer-title"
      onClose={handleClose}
      onClick={(event) => {
        // Клик по затемнению вокруг панели закрывает корзину
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <div className="drawer-body">
        <header className="drawer-header">
          <h2 id="drawer-title">{title}</h2>
          <button
            type="button"
            className="icon-button"
            onClick={() => dialog.current?.close()}
            aria-label="Закрыть корзину"
          >
            ✕
          </button>
        </header>

        {order ? (
          <div className="empty">
            <p>
              Заказ <strong>№ {order.orderId}</strong> на сумму{' '}
              <strong>{formatPrice(order.total)}</strong> принят.
            </p>
            <p className="notice">
              Это демо-версия магазина: заказ никуда не отправлен, оплата не
              списывается.
            </p>
            <button
              type="button"
              className="button"
              onClick={() => dialog.current?.close()}
            >
              Вернуться в каталог
            </button>
          </div>
        ) : lines.length === 0 ? (
          <p className="empty muted">Пока пусто. Выберите игрушки для ёлки!</p>
        ) : (
          <>
            {!checkout && (
              <ul className="lines">
                {lines.map(({ product, quantity }) => (
                  <li key={product.id} className="line">
                    <ToyArt shape={product.shape} colors={product.colors} />
                    <div>
                      <div>{product.name}</div>
                      <div className="muted">
                        {formatPrice(product.price * quantity)}
                      </div>
                    </div>
                    <QuantityControl
                      name={product.name}
                      quantity={quantity}
                      onChange={(next) => onQuantityChange(product.id, next)}
                    />
                  </li>
                ))}
              </ul>
            )}

            <dl className="totals">
              <div>
                <dt>Товары</dt>
                <dd>{formatPrice(subtotal)}</dd>
              </div>
              <div>
                <dt>Доставка</dt>
                <dd>{delivery ? formatPrice(delivery) : 'Бесплатно'}</dd>
              </div>
              <div className="total">
                <dt>Итого</dt>
                <dd>{formatPrice(subtotal + delivery)}</dd>
              </div>
            </dl>
            {delivery > 0 && (
              <p className="muted">
                До бесплатной доставки{' '}
                {formatPrice(FREE_DELIVERY_FROM - subtotal)}
              </p>
            )}

            {checkout ? (
              <form className="checkout" onSubmit={handleSubmit}>
                <p className="notice">
                  Демо-режим: не вводите настоящие личные данные.
                </p>
                <label>
                  Имя
                  <input name="name" autoComplete="name" maxLength={100} required />
                </label>
                <label>
                  Телефон
                  <input
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+7 900 000-00-00"
                    maxLength={30}
                    required
                  />
                </label>
                <label>
                  Адрес доставки
                  <textarea
                    name="address"
                    autoComplete="street-address"
                    rows={2}
                    maxLength={300}
                    required
                  />
                </label>
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
                <button type="submit" className="button" disabled={sending}>
                  {sending ? 'Отправляем…' : 'Подтвердить заказ'}
                </button>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => setCheckout(false)}
                >
                  ← Назад в корзину
                </button>
              </form>
            ) : (
              <button
                type="button"
                className="button"
                onClick={() => setCheckout(true)}
              >
                Оформить заказ
              </button>
            )}
          </>
        )}
      </div>
    </dialog>
  )
}
