import { MoonIcon, SunIcon } from 'lucide-react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { Theme } from '@/useTheme'

interface Props {
  mode: Theme
  onChange: (mode: Theme) => void
}

const itemClass =
  'data-[state=on]:bg-accent data-[state=on]:text-accent-foreground'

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
      <ToggleGroupItem value="light" aria-label="Светлая тема" className={itemClass}>
        <SunIcon />
        <span className="hidden sm:inline">Светлая</span>
      </ToggleGroupItem>
      <ToggleGroupItem value="dark" aria-label="Тёмная тема" className={itemClass}>
        <MoonIcon />
        <span className="hidden sm:inline">Тёмная</span>
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
