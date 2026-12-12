import { createTheme } from '@mui/material/styles'
import type { Theme as ThemeMode } from './useTheme'

export function createAppTheme(mode: ThemeMode) {
  const light = mode === 'light'

  return createTheme({
    palette: {
      mode,
      primary: { main: light ? '#c62839' : '#ff6b6b' },
      secondary: { main: light ? '#1f7a55' : '#4fd18b' },
      background: light
        ? { default: '#f7f5f0', paper: '#ffffff' }
        : { default: '#121212', paper: '#1e1e1e' },
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: '"Roboto", system-ui, "Segoe UI", sans-serif',
      // По-русски заглавные буквы на кнопках читаются хуже
      button: { textTransform: 'none', fontWeight: 500 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          html: {
            scrollBehavior: 'smooth',
            WebkitTapHighlightColor: 'transparent',
            '@media (prefers-reduced-motion: reduce)': {
              scrollBehavior: 'auto',
            },
          },
          // Отступы под вырез экрана и жесты на телефонах
          body: {
            paddingLeft: 'env(safe-area-inset-left)',
            paddingRight: 'env(safe-area-inset-right)',
          },
        },
      },
      // Пальцем нужно попадать: минимум 44 пикселя
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { minHeight: 44 } },
      },
      MuiOutlinedInput: {
        styleOverrides: { root: { minHeight: 44 } },
      },
    },
  })
}
