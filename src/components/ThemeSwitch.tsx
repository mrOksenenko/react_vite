import { MoonIcon, SunIcon } from 'lucide-react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { Theme } from '@/useTheme'

interface Props {
  mode: Theme
  onChange: (mode: Theme) => void
}

export function ThemeSwitch({ mode, onChange }: Props) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      spacing={0}
      value={mode}
      aria-label="Тема"
      onValueChange={(next) => {
        // Повторное нажатие снимает выбор: игнорируем
        if (next) onChange(next as Theme)
      }}
    >
      <ToggleGroupItem value="light" aria-label="Светлая тема">
        <SunIcon />
        <span className="hidden sm:inline">Светлая</span>
      </ToggleGroupItem>
      <ToggleGroupItem value="dark" aria-label="Тёмная тема">
        <MoonIcon />
        <span className="hidden sm:inline">Тёмная</span>
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
