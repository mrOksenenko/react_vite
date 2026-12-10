import { MAX_QUANTITY } from '../../shared/catalog'

interface Props {
  name: string
  quantity: number
  onChange: (quantity: number) => void
}

export function QuantityControl({ name, quantity, onChange }: Props) {
  return (
    <div className="quantity">
      <button
        type="button"
        onClick={() => onChange(quantity - 1)}
        aria-label={`Убрать одну штуку: ${name}`}
      >
        −
      </button>
      <span aria-live="polite">{quantity}</span>
      <button
        type="button"
        onClick={() => onChange(quantity + 1)}
        disabled={quantity >= MAX_QUANTITY}
        aria-label={`Добавить ещё одну штуку: ${name}`}
      >
        +
      </button>
    </div>
  )
}
