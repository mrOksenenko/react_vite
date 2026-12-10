import type { Product } from '../../shared/catalog'
import { formatPrice } from '../format'
import { QuantityControl } from './QuantityControl'
import { ToyArt } from './ToyArt'

interface Props {
  product: Product
  quantity: number
  onQuantityChange: (quantity: number) => void
}

export function ProductCard({ product, quantity, onQuantityChange }: Props) {
  return (
    <li className="card">
      {product.badge && <span className="badge">{product.badge}</span>}
      <div className="card-art">
        <ToyArt shape={product.shape} colors={product.colors} />
      </div>
      <h3>{product.name}</h3>
      <p className="muted">{product.description}</p>
      <div className="card-footer">
        <strong className="price">{formatPrice(product.price)}</strong>
        {quantity > 0 ? (
          <QuantityControl
            name={product.name}
            quantity={quantity}
            onChange={onQuantityChange}
          />
        ) : (
          <button
            type="button"
            className="button"
            onClick={() => onQuantityChange(1)}
            aria-label={`Добавить в корзину: ${product.name}`}
          >
            В корзину
          </button>
        )}
      </div>
    </li>
  )
}
