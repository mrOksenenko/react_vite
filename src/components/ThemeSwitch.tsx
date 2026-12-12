import DarkModeIcon from '@mui/icons-material/DarkMode'
import LightModeIcon from '@mui/icons-material/LightMode'
import Box from '@mui/material/Box'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import type { Theme } from '../useTheme'

interface Props {
  mode: Theme
  onChange: (mode: Theme) => void
}

const buttonSx = { minWidth: 44, minHeight: 40, px: { xs: 1, sm: 2 } }

export function ThemeSwitch({ mode, onChange }: Props) {
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={mode}
      aria-label="Тема"
      onChange={(_, next: Theme | null) => {
        // Нажатие на уже выбранную кнопку снимает выбор: игнорируем
        if (next) onChange(next)
      }}
    >
      <ToggleButton value="light" aria-label="Светлая тема" sx={buttonSx}>
        <LightModeIcon fontSize="small" />
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' }, ml: 1 }}>
          Светлая
        </Box>
      </ToggleButton>
      <ToggleButton value="dark" aria-label="Тёмная тема" sx={buttonSx}>
        <DarkModeIcon fontSize="small" />
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' }, ml: 1 }}>
          Тёмная
        </Box>
      </ToggleButton>
    </ToggleButtonGroup>
  )
}
