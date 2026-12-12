import SearchIcon from '@mui/icons-material/Search'
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart'
import AppBar from '@mui/material/AppBar'
import Badge from '@mui/material/Badge'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Container from '@mui/material/Container'
import CssBaseline from '@mui/material/CssBaseline'
import Grid from '@mui/material/Grid'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Stack from '@mui/material/Stack'
import { ThemeProvider } from '@mui/material/styles'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import TextField from '@mui/material/TextField'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import { useEffect, useMemo, useState } from 'react'
import {
  FREE_DELIVERY_FROM,
  categories,
  type Category,
  type Product,
} from '../shared/catalog'
import { fetchProducts } from './api'
import { CartDrawer, type CartLine } from './components/CartDrawer'
import { ProductCard } from './components/ProductCard'
import { Snow } from './components/Snow'
import { ThemeSwitch } from './components/ThemeSwitch'
import { formatPrice } from './format'
import { createAppTheme } from './theme'
import { useCart } from './useCart'
import { useTheme } from './useTheme'

const sortOptions = {
  popular: 'Популярные',
  cheap: 'Подешевле',
  expensive: 'Подороже',
} as const

type Sort = keyof typeof sortOptions

function App() {
  const { theme: mode, chooseTheme } = useTheme()
  const theme = useMemo(() => createAppTheme(mode), [mode])
  const [products, setProducts] = useState<Product[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('popular')
  const [cartOpen, setCartOpen] = useState(false)
  const { cart, setQuantity, clear } = useCart()

  useEffect(() => {
    fetchProducts().then(setProducts, () => setFailed(true))
  }, [attempt])

  const lines: CartLine[] = (products ?? [])
    .filter((product) => cart[product.id])
    .map((product) => ({ product, quantity: cart[product.id] }))
  const count = lines.reduce((sum, line) => sum + line.quantity, 0)

  const needle = query.trim().toLowerCase()
  const visible = (products ?? []).filter(
    (product) =>
      (category === 'all' || product.category === category) &&
      product.name.toLowerCase().includes(needle),
  )
  if (sort === 'cheap') visible.sort((a, b) => a.price - b.price)
  if (sort === 'expensive') visible.sort((a, b) => b.price - a.price)

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline enableColorScheme />

      <AppBar
        position="sticky"
        color="default"
        sx={{ pt: 'env(safe-area-inset-top)' }}
      >
        <Toolbar
          sx={{
            width: 1,
            maxWidth: 1200,
            mx: 'auto',
            justifyContent: 'space-between',
            gap: 1,
          }}
        >
          <Typography
            variant="h6"
            component="a"
            href="/"
            sx={{
              color: 'inherit',
              fontWeight: 700,
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            🎄 Ёлкино
          </Typography>

          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <ThemeSwitch mode={mode} onChange={chooseTheme} />
            <IconButton
              onClick={() => setCartOpen(true)}
              aria-label={`Корзина, товаров: ${count}`}
              sx={{ display: { xs: 'inline-flex', sm: 'none' }, width: 44, height: 44 }}
            >
              <Badge badgeContent={count} color="primary" showZero>
                <ShoppingCartIcon />
              </Badge>
            </IconButton>
            <Button
              variant="contained"
              startIcon={<ShoppingCartIcon />}
              onClick={() => setCartOpen(true)}
              sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
            >
              Корзина ({count})
            </Button>
          </Stack>
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ px: { xs: 1.5, sm: 2 } }}>
        <Box
          component="section"
          sx={{
            position: 'relative',
            overflow: 'hidden',
            mt: { xs: 1.5, sm: 2 },
            px: 2,
            py: { xs: 4, sm: 7 },
            borderRadius: { xs: 3, sm: 4 },
            textAlign: 'center',
            color: '#fff',
            background: 'linear-gradient(135deg, #0b3d2e 0%, #1e6b4f 100%)',
          }}
        >
          <Snow />
          <Stack
            spacing={{ xs: 1.5, sm: 2 }}
            sx={{ position: 'relative', alignItems: 'center' }}
          >
            <Typography
              variant="h3"
              component="h1"
              sx={{
                maxWidth: '18ch',
                fontSize: { xs: '1.75rem', sm: '2.75rem' },
                fontWeight: 700,
                lineHeight: 1.15,
                textWrap: 'balance',
              }}
            >
              Игрушки, с которых начинается праздник
            </Typography>
            <Typography sx={{ maxWidth: '44ch', opacity: 0.85, textWrap: 'balance' }}>
              Шары, фигурки и гирлянды для вашей ёлки. Бесплатная доставка от{' '}
              {formatPrice(FREE_DELIVERY_FROM)}.
            </Typography>
            <Button variant="contained" size="large" href="#catalog">
              Смотреть каталог
            </Button>
          </Stack>
        </Box>

        <Box component="main" id="catalog" sx={{ pt: 2, pb: 4, scrollMarginTop: 80 }}>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={1.5}
            sx={{
              mb: 2,
              justifyContent: 'space-between',
              alignItems: { md: 'center' },
            }}
          >
            <Tabs
              value={category}
              onChange={(_, value: Category | 'all') => setCategory(value)}
              variant="scrollable"
              scrollButtons="auto"
              allowScrollButtonsMobile
              aria-label="Категории"
              sx={{
                minWidth: 0,
                borderBottom: 1,
                borderColor: 'divider',
                '& .MuiTab-root': { minWidth: 0, px: 2 },
              }}
            >
              <Tab value="all" label="Все" />
              {(Object.keys(categories) as Category[]).map((key) => (
                <Tab key={key} value={key} label={categories[key]} />
              ))}
            </Tabs>

            <Stack direction="row" spacing={1}>
              <TextField
                type="search"
                size="small"
                placeholder="Поиск"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                sx={{ flex: 1, minWidth: 0 }}
                slotProps={{
                  htmlInput: { 'aria-label': 'Поиск по названию' },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <TextField
                select
                size="small"
                value={sort}
                onChange={(event) => setSort(event.target.value as Sort)}
                sx={{ width: { xs: '48%', md: 180 } }}
                slotProps={{
                  // Родной список выбора удобнее на телефоне
                  select: { native: true },
                  htmlInput: { 'aria-label': 'Сортировка' },
                }}
              >
                {Object.entries(sortOptions).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </TextField>
            </Stack>
          </Stack>

          {failed ? (
            <Stack spacing={2} role="alert" sx={{ alignItems: 'center', py: 6 }}>
              <Typography>Не удалось загрузить каталог.</Typography>
              <Button
                variant="contained"
                onClick={() => {
                  setFailed(false)
                  setAttempt((n) => n + 1)
                }}
              >
                Повторить
              </Button>
            </Stack>
          ) : !products ? (
            <Stack spacing={2} sx={{ alignItems: 'center', py: 6 }}>
              <CircularProgress aria-label="Загрузка каталога" />
              <Typography color="text.secondary">Распаковываем игрушки…</Typography>
            </Stack>
          ) : visible.length === 0 ? (
            <Typography color="text.secondary" sx={{ textAlign: 'center', py: 6 }}>
              Ничего не нашлось. Попробуйте иначе.
            </Typography>
          ) : (
            <Grid
              container
              component="ul"
              spacing={{ xs: 1, sm: 2 }}
              sx={{ listStyle: 'none', m: 0, p: 0 }}
            >
              {visible.map((product) => (
                <Grid
                  key={product.id}
                  component="li"
                  size={{ xs: 6, sm: 4, md: 3 }}
                >
                  <ProductCard
                    product={product}
                    quantity={cart[product.id] ?? 0}
                    onQuantityChange={(next) => setQuantity(product.id, next)}
                  />
                </Grid>
              ))}
            </Grid>
          )}
        </Box>
      </Container>

      <Typography
        component="footer"
        variant="caption"
        color="text.secondary"
        sx={{
          display: 'block',
          textAlign: 'center',
          px: 2,
          pb: 'calc(env(safe-area-inset-bottom) + 24px)',
        }}
      >
        Ёлкино — демонстрационный магазин новогодних игрушек
      </Typography>

      <CartDrawer
        open={cartOpen}
        lines={lines}
        onClose={() => setCartOpen(false)}
        onQuantityChange={setQuantity}
        onOrdered={clear}
      />
    </ThemeProvider>
  )
}

export default App
