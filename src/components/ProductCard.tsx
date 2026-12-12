import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardActions from '@mui/material/CardActions'
import CardContent from '@mui/material/CardContent'
import Chip from '@mui/material/Chip'
import Typography from '@mui/material/Typography'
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
    <Card
      sx={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        height: 1,
      }}
    >
      {product.badge && (
        <Chip
          label={product.badge}
          size="small"
          color="warning"
          sx={{ position: 'absolute', top: 14, left: 14, zIndex: 1, fontWeight: 700 }}
        />
      )}
      <Box
        sx={{
          m: { xs: 1, sm: 1.5 },
          mb: 0,
          p: 1.5,
          display: 'grid',
          placeItems: 'center',
          borderRadius: 2,
          bgcolor: 'action.hover',
        }}
      >
        <Box sx={{ width: 1, maxWidth: 150, aspectRatio: '1' }}>
          <ToyArt shape={product.shape} colors={product.colors} />
        </Box>
      </Box>

      <CardContent
        sx={{ flexGrow: 1, px: { xs: 1.25, sm: 2 }, py: 1, '&:last-child': { pb: 1 } }}
      >
        <Typography
          variant="subtitle1"
          component="h3"
          sx={{ fontWeight: 500, lineHeight: 1.25, fontSize: { xs: '0.95rem', sm: '1rem' } }}
        >
          {product.name}
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mt: 0.5, fontSize: { xs: '0.8rem', sm: '0.875rem' } }}
        >
          {product.description}
        </Typography>
      </CardContent>

      <CardActions
        disableSpacing
        sx={{
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'stretch', sm: 'center' },
          justifyContent: 'space-between',
          gap: 1,
          px: { xs: 1.25, sm: 2 },
          pt: 0,
          pb: { xs: 1.25, sm: 2 },
        }}
      >
        <Typography variant="h6" component="p" sx={{ fontWeight: 700 }}>
          {formatPrice(product.price)}
        </Typography>
        {quantity > 0 ? (
          <Box sx={{ width: { xs: 1, sm: 'auto' } }}>
            <QuantityControl
              name={product.name}
              quantity={quantity}
              onChange={onQuantityChange}
            />
          </Box>
        ) : (
          <Button
            variant="contained"
            onClick={() => onQuantityChange(1)}
            aria-label={`Добавить в корзину: ${product.name}`}
          >
            В корзину
          </Button>
        )}
      </CardActions>
    </Card>
  )
}
