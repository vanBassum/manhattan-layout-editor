import { Icon, type IconName } from './icons'
import type { Theme, View } from './preferences'
import { useDropdown } from './useDropdown'

const VIEWS: { view: View; icon: IconName; label: string }[] = [
  { view: 'schematic', icon: 'schematic', label: 'Schematic' },
  { view: 'pcb', icon: 'grid', label: 'PCB' },
  { view: 'simulation', icon: 'wave', label: 'Simulation' },
]

const THEMES: { theme: Theme; icon: IconName; label: string }[] = [
  { theme: 'light', icon: 'sun', label: 'Light' },
  { theme: 'dark', icon: 'moon', label: 'Dark' },
]

interface ViewBarProps {
  view: View
  onChange: (view: View) => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
}

/**
 * The bar on the left, like an editor's activity bar: an icon for each view, one shown at a time, its
 * name on hovering; the settings at the foot.
 */
export function ViewBar({ view, onChange, theme, onThemeChange }: ViewBarProps) {
  const settings = useDropdown()
  return (
    <nav className="view-bar" aria-label="Views">
      {VIEWS.map((v) => (
        <button
          key={v.view}
          className={v.view === view ? 'view-button active' : 'view-button'}
          aria-current={v.view === view ? 'page' : undefined}
          aria-label={v.label}
          data-tip={v.label}
          onClick={() => onChange(v.view)}
        >
          <Icon name={v.icon} />
        </button>
      ))}
      <span className="view-bar-spacer" />
      <div className="menu" ref={settings.menuRef}>
        <button
          className={settings.open ? 'view-button active' : 'view-button'}
          aria-label="Settings"
          aria-haspopup="menu"
          aria-expanded={settings.open}
          data-tip={settings.open ? undefined : 'Settings'}
          onClick={() => settings.setOpen(!settings.open)}
        >
          <Icon name="settings" />
        </button>
        {settings.open && (
          <div className="menu-list view-bar-menu" role="menu">
            <p className="menu-heading">Theme</p>
            {THEMES.map((t) => (
              <button
                key={t.theme}
                role="menuitemradio"
                aria-checked={theme === t.theme}
                className={theme === t.theme ? 'checked' : undefined}
                onClick={() => {
                  onThemeChange(t.theme)
                  settings.setOpen(false)
                }}
              >
                <Icon name={t.icon} />
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </nav>
  )
}
