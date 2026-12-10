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
import { formatPrice } from './format'
import { useCart } from './useCart'

const sortOptions = {
  popular: 'Популярные',
  cheap: 'Подешевле',
  expensive: 'Подороже',
} as const

type Sort = keyof typeof sortOptions

function App() {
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
      <header className="topbar">
        <a className="logo" href="/">
          🎄 Ёлкино
        </a>
        <div className="topbar-actions">
          <ThemeSwitch />
          <button
            type="button"
            className="cart-button"
            onClick={() => setCartOpen(true)}
          >
            Корзина <span className="cart-count">{count}</span>
          </button>
        </div>
      </header>

      <section className="hero">
        <Snow />
        <h1>Игрушки, с которых начинается праздник</h1>
        <p>
          Шары, фигурки и гирлянды для вашей ёлки. Бесплатная доставка от{' '}
          {formatPrice(FREE_DELIVERY_FROM)}.
        </p>
        <a className="button" href="#catalog">
          Смотреть каталог
        </a>
      </section>

      <main id="catalog">
        <div className="toolbar">
          <div
            className="segmented categories"
            role="group"
            aria-label="Категории"
          >
            {(['all', ...Object.keys(categories)] as (Category | 'all')[]).map(
              (key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={category === key}
                  onClick={() => setCategory(key)}
                >
                  {key === 'all' ? 'Все' : categories[key]}
                </button>
              ),
            )}
          </div>
          <input
            type="search"
            placeholder="Поиск"
            aria-label="Поиск по названию"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            aria-label="Сортировка"
            value={sort}
            onChange={(event) => setSort(event.target.value as Sort)}
          >
            {Object.entries(sortOptions).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {failed ? (
          <div className="empty" role="alert">
            <p>Не удалось загрузить каталог.</p>
            <button
              type="button"
              className="button"
              onClick={() => {
                setFailed(false)
                setAttempt((n) => n + 1)
              }}
            >
              Повторить
            </button>
          </div>
        ) : !products ? (
          <p className="empty muted">Распаковываем игрушки…</p>
        ) : visible.length === 0 ? (
          <p className="empty muted">Ничего не нашлось. Попробуйте иначе.</p>
        ) : (
          <ul className="grid">
            {visible.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                quantity={cart[product.id] ?? 0}
                onQuantityChange={(next) => setQuantity(product.id, next)}
              />
            ))}
          </ul>
        )}
      </main>

      <footer className="footer">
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
