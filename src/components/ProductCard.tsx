import type { Product } from '../../shared/catalog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
    <Card className="relative h-full gap-2 p-2 sm:gap-3 sm:p-3">
      {product.badge && (
        <Badge className="absolute top-3.5 left-3.5 z-10 bg-amber-400 font-bold text-amber-950 sm:top-5 sm:left-5">
          {product.badge}
        </Badge>
      )}
      <div className="grid place-items-center rounded-lg bg-muted p-3">
        <div className="aspect-square w-full max-w-37.5">
          <ToyArt shape={product.shape} colors={product.colors} />
        </div>
      </div>

      <CardContent className="flex-1 px-1">
        <h3 className="text-[0.95rem] leading-tight font-medium sm:text-base">
          {product.name}
        </h3>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
          {product.description}
        </p>
      </CardContent>

      <div className="flex flex-col gap-2 px-1 sm:flex-row sm:items-center sm:justify-between">
        <strong className="text-lg">{formatPrice(product.price)}</strong>
        {quantity > 0 ? (
          <div className="sm:w-36">
            <QuantityControl
              name={product.name}
              quantity={quantity}
              onChange={onQuantityChange}
            />
          </div>
        ) : (
          <Button
            onClick={() => onQuantityChange(1)}
            aria-label={`Добавить в корзину: ${product.name}`}
          >
            В корзину
          </Button>
        )}
      </div>
    </Card>
  )
}
