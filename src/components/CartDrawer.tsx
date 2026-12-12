import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CloseIcon from '@mui/icons-material/Close'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Divider from '@mui/material/Divider'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import LinearProgress from '@mui/material/LinearProgress'
import Stack from '@mui/material/Stack'
import { useTheme } from '@mui/material/styles'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useState, type ComponentProps } from 'react'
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

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <Stack
      direction="row"
      sx={{
        justifyContent: 'space-between',
        ...(bold && { typography: 'h6', pt: 0.5 }),
      }}
    >
      <span>{label}</span>
      <span>{value}</span>
    </Stack>
  )
}

export function CartDrawer({
  open,
  lines,
  onClose,
  onQuantityChange,
  onOrdered,
}: Props) {
  const theme = useTheme()
  // На телефоне корзина выезжает снизу, на широком экране — справа
  const wide = useMediaQuery(theme.breakpoints.up('sm'), { noSsr: true })
  const [checkout, setCheckout] = useState(false)
  const [order, setOrder] = useState<OrderResponse | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const subtotal = lines.reduce(
    (sum, line) => sum + line.product.price * line.quantity,
    0,
  )
  const delivery = deliveryPrice(subtotal)

  // Состояние сбрасываем после закрытия, чтобы содержимое не мигало во время анимации
  function reset() {
    setCheckout(false)
    setOrder(null)
    setError('')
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
    <Drawer
      anchor={wide ? 'right' : 'bottom'}
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-labelledby': 'drawer-title',
          sx: {
            width: { xs: 1, sm: 420 },
            maxHeight: { xs: '92dvh', sm: 1 },
            borderRadius: { xs: '28px 28px 0 0', sm: '28px 0 0 28px' },
          },
        },
        transition: { onExited: reset },
      }}
    >
      <Stack
        spacing={2}
        sx={{ p: 2, pb: 'calc(env(safe-area-inset-bottom) + 16px)' }}
      >
        <Stack
          direction="row"
          sx={{ justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Typography id="drawer-title" variant="h5" component="h2">
            {title}
          </Typography>
          <IconButton
            onClick={onClose}
            aria-label="Закрыть корзину"
            sx={{ width: 44, height: 44 }}
          >
            <CloseIcon />
          </IconButton>
        </Stack>

        {order ? (
          <Stack
            spacing={2}
            sx={{ alignItems: 'center', textAlign: 'center', py: 2 }}
          >
            <Typography>
              Заказ <strong>№ {order.orderId}</strong> на сумму{' '}
              <strong>{formatPrice(order.total)}</strong> принят.
            </Typography>
            <Alert severity="info">
              Это демо-версия магазина: заказ никуда не отправлен, оплата не
              списывается.
            </Alert>
            <Button variant="contained" onClick={onClose}>
              Вернуться в каталог
            </Button>
          </Stack>
        ) : lines.length === 0 ? (
          <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
            Пока пусто. Выберите игрушки для ёлки!
          </Typography>
        ) : (
          <>
            {!checkout && (
              <Stack divider={<Divider />}>
                {lines.map(({ product, quantity }) => (
                  <Stack
                    key={product.id}
                    direction="row"
                    spacing={1.5}
                    sx={{ alignItems: 'center', py: 1 }}
                  >
                    <Box sx={{ width: 48, height: 48, flex: 'none' }}>
                      <ToyArt shape={product.shape} colors={product.colors} />
                    </Box>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography>{product.name}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {formatPrice(product.price * quantity)}
                      </Typography>
                    </Box>
                    <QuantityControl
                      name={product.name}
                      quantity={quantity}
                      onChange={(next) => onQuantityChange(product.id, next)}
                    />
                  </Stack>
                ))}
              </Stack>
            )}

            <Stack spacing={0.5}>
              <Row label="Товары" value={formatPrice(subtotal)} />
              <Row
                label="Доставка"
                value={delivery ? formatPrice(delivery) : 'Бесплатно'}
              />
              <Divider sx={{ my: 0.5 }} />
              <Row label="Итого" value={formatPrice(subtotal + delivery)} bold />
            </Stack>

            {delivery > 0 && (
              <Box>
                <Typography variant="body2" color="text.secondary">
                  До бесплатной доставки {formatPrice(FREE_DELIVERY_FROM - subtotal)}
                </Typography>
                <LinearProgress
                  variant="determinate"
                  value={(subtotal / FREE_DELIVERY_FROM) * 100}
                  aria-label="Прогресс до бесплатной доставки"
                  sx={{ mt: 1, height: 6, borderRadius: 3 }}
                />
              </Box>
            )}

            {checkout ? (
              <Stack component="form" spacing={2} onSubmit={handleSubmit}>
                <Alert severity="warning">
                  Демо-режим: не вводите настоящие личные данные.
                </Alert>
                <TextField
                  label="Имя"
                  name="name"
                  autoComplete="name"
                  required
                  fullWidth
                  slotProps={{ htmlInput: { maxLength: 100 } }}
                />
                <TextField
                  label="Телефон"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+7 900 000-00-00"
                  required
                  fullWidth
                  slotProps={{ htmlInput: { maxLength: 30 } }}
                />
                <TextField
                  label="Адрес доставки"
                  name="address"
                  autoComplete="street-address"
                  multiline
                  minRows={2}
                  required
                  fullWidth
                  slotProps={{ htmlInput: { maxLength: 300 } }}
                />
                {error && (
                  <Alert severity="error" role="alert">
                    {error}
                  </Alert>
                )}
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  fullWidth
                  disabled={sending}
                  startIcon={
                    sending ? <CircularProgress size={18} color="inherit" /> : undefined
                  }
                >
                  {sending ? 'Отправляем…' : 'Подтвердить заказ'}
                </Button>
                <Button
                  startIcon={<ArrowBackIcon />}
                  onClick={() => setCheckout(false)}
                >
                  Назад в корзину
                </Button>
              </Stack>
            ) : (
              <Button
                variant="contained"
                size="large"
                fullWidth
                onClick={() => setCheckout(true)}
              >
                Оформить заказ
              </Button>
            )}
          </>
        )}
      </Stack>
    </Drawer>
  )
}
