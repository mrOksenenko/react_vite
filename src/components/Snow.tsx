import Box from '@mui/material/Box'
import { keyframes } from '@mui/material/styles'

const fall = keyframes`
  to {
    top: 100%;
    transform: rotate(360deg);
  }
`

const flakes = Array.from({ length: 30 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  size: `${0.5 + ((i * 7) % 5) * 0.18}rem`,
  duration: `${6 + ((i * 11) % 7)}s`,
  delay: `-${(i * 13) % 12}s`,
}))

export function Snow() {
  return (
    <Box
      aria-hidden="true"
      sx={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        color: '#fff',
        '@media (prefers-reduced-motion: reduce)': { display: 'none' },
      }}
    >
      {flakes.map((flake, i) => (
        <Box
          key={i}
          component="span"
          sx={{
            position: 'absolute',
            top: '-1.5rem',
            left: flake.left,
            fontSize: flake.size,
            opacity: 0.5,
            animation: `${fall} ${flake.duration} linear ${flake.delay} infinite`,
          }}
        >
          ❄
        </Box>
      ))}
    </Box>
  )
}
