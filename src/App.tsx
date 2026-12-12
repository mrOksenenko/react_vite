import { SearchIcon, ShoppingCartIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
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
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatPrice } from './format'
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
    <>
      <header className="sticky top-0 z-40 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-300 items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <a href="/" className="text-lg font-bold whitespace-nowrap">
            🎄 Ёлкино
          </a>

          <div className="flex items-center gap-2">
            <ThemeSwitch mode={mode} onChange={chooseTheme} />
            <Button
              size="icon"
              className="relative sm:hidden"
              onClick={() => setCartOpen(true)}
              aria-label={`Корзина, товаров: ${count}`}
            >
              <ShoppingCartIcon />
              <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-amber-400 px-1 text-xs font-bold text-amber-950">
                {count}
              </span>
            </Button>
            <Button className="hidden sm:inline-flex" onClick={() => setCartOpen(true)}>
              <ShoppingCartIcon />
              Корзина ({count})
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-300 px-3 sm:px-4">
        <section className="relative mt-3 grid justify-items-center gap-3 overflow-hidden rounded-3xl bg-linear-to-br from-[#0b3d2e] to-[#1e6b4f] px-4 py-10 text-center text-white sm:mt-4 sm:gap-4 sm:py-16">
          <Snow />
          <h1 className="relative max-w-[18ch] text-balance text-[1.75rem] leading-tight font-bold sm:text-5xl">
            Игрушки, с которых начинается праздник
          </h1>
          <p className="relative max-w-[44ch] text-balance opacity-85">
            Шары, фигурки и гирлянды для вашей ёлки. Бесплатная доставка от{' '}
            {formatPrice(FREE_DELIVERY_FROM)}.
          </p>
          <Button size="lg" className="relative" asChild>
            <a href="#catalog">Смотреть каталог</a>
          </Button>
        </section>

        <main id="catalog" className="scroll-mt-20 pt-4 pb-8">
          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <Tabs
              value={category}
              onValueChange={(value) => setCategory(value as Category | 'all')}
              className="min-w-0"
            >
              {/* На телефоне вкладки прокручиваются по горизонтали */}
              <TabsList
                aria-label="Категории"
                className="h-auto w-full justify-start overflow-x-auto [scrollbar-width:none] sm:w-fit [&::-webkit-scrollbar]:hidden"
              >
                <TabsTrigger value="all" className="h-10 flex-none px-4 sm:h-8">
                  Все
                </TabsTrigger>
                {(Object.keys(categories) as Category[]).map((key) => (
                  <TabsTrigger
                    key={key}
                    value={key}
                    className="h-10 flex-none px-4 sm:h-8"
                  >
                    {categories[key]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Поиск"
                  aria-label="Поиск по названию"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="pl-9"
                />
              </div>
              <NativeSelect
                aria-label="Сортировка"
                value={sort}
                onChange={(event) => setSort(event.target.value as Sort)}
                className="w-[52%] md:w-44"
              >
                {Object.entries(sortOptions).map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          </div>

          {failed ? (
            <div role="alert" className="grid justify-items-center gap-4 py-12">
              <p>Не удалось загрузить каталог.</p>
              <Button
                onClick={() => {
                  setFailed(false)
                  setAttempt((n) => n + 1)
                }}
              >
                Повторить
              </Button>
            </div>
          ) : !products ? (
            <div className="grid justify-items-center gap-4 py-12 text-muted-foreground">
              <Spinner className="size-8" aria-label="Загрузка каталога" />
              <p>Распаковываем игрушки…</p>
            </div>
          ) : visible.length === 0 ? (
            <p className="py-12 text-center text-muted-foreground">
              Ничего не нашлось. Попробуйте иначе.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 md:grid-cols-4">
              {visible.map((product) => (
                <li key={product.id}>
                  <ProductCard
                    product={product}
                    quantity={cart[product.id] ?? 0}
                    onQuantityChange={(next) => setQuantity(product.id, next)}
                  />
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>

      <footer className="px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-center text-xs text-muted-foreground">
        Ёлкино — демонстрационный магазин новогодних игрушек
      </footer>

      <CartDrawer
        open={cartOpen}
        lines={lines}
        onClose={() => setCartOpen(false)}
        onQuantityChange={setQuantity}
        onOrdered={clear}
      />
    </>
  )
}

export default App
