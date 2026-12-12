import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { MAX_QUANTITY } from '../../shared/catalog'

interface Props {
  name: string
  quantity: number
  onChange: (quantity: number) => void
}

const buttonSx = { width: 44, height: 44, bgcolor: 'action.hover' }

export function QuantityControl({ name, quantity, onChange }: Props) {
  return (
    <Stack
      direction="row"
      sx={{ alignItems: 'center', justifyContent: 'space-between' }}
    >
      <IconButton
        sx={buttonSx}
        onClick={() => onChange(quantity - 1)}
        aria-label={`Убрать одну штуку: ${name}`}
      >
        <RemoveIcon fontSize="small" />
      </IconButton>
      <Typography
        component="span"
        aria-live="polite"
        sx={{ minWidth: 28, textAlign: 'center', fontWeight: 700 }}
      >
        {quantity}
      </Typography>
      <IconButton
        sx={buttonSx}
        onClick={() => onChange(quantity + 1)}
        disabled={quantity >= MAX_QUANTITY}
        aria-label={`Добавить ещё одну штуку: ${name}`}
      >
        <AddIcon fontSize="small" />
      </IconButton>
    </Stack>
  )
}
