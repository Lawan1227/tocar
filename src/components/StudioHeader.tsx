import { Download, Moon, Sun, WifiOff } from 'lucide-react'
import { STRICTNESS_ORDER, STRICTNESS_PRESETS } from '../audio/strictness.ts'
import type { StrictnessLevel, ThemeMode } from '../db/tocarDb.ts'

interface StudioHeaderProps {
  theme: ThemeMode
  strictness: StrictnessLevel
  isOnline: boolean
  offlineReady: boolean
  canInstall: boolean
  onToggleTheme: () => void
  onChangeStrictness: (level: StrictnessLevel) => void
  onInstall: () => void
}

export function StudioHeader({
  theme,
  strictness,
  isOnline,
  offlineReady,
  canInstall,
  onToggleTheme,
  onChangeStrictness,
  onInstall,
}: StudioHeaderProps) {
  return (
    <header className="studio-panel border-x-0 border-t-0 px-4 py-3 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-(--border-strong) bg-(--surface-elevated)"
            aria-hidden="true"
          >
            <svg viewBox="0 0 28 28" className="h-6 w-6">
              <rect x="3" y="10" width="2.5" height="8" rx="1.25" fill="var(--ink-subtle)" />
              <rect x="8" y="6" width="2.5" height="16" rx="1.25" fill="var(--ink-muted)" />
              <rect x="13" y="3" width="3" height="22" rx="1.5" fill="var(--accent)" />
              <rect x="18.5" y="7" width="2.5" height="14" rx="1.25" fill="var(--ink-muted)" />
              <rect x="23.5" y="11" width="2.5" height="6" rx="1.25" fill="var(--ink-subtle)" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight text-(--ink) sm:text-xl">
                Tocar
              </h1>
              <span className="rounded-md bg-(--surface-elevated) px-2 py-0.5 font-mono text-xs font-medium text-(--ink-muted)">
                Fase 1 · Detector
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-(--ink-muted)">
              {!isOnline ? (
                <span className="inline-flex items-center gap-1 text-(--warn)">
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Modo offline ativo
                </span>
              ) : offlineReady ? (
                <span>Pronto para uso offline</span>
              ) : (
                <span>Gaita em Dó · Violão Nylon</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div
            role="group"
            aria-label="Rigor de afinação e ritmo"
            className="inline-flex rounded-xl border border-(--border) bg-(--surface-elevated) p-1"
          >
            {STRICTNESS_ORDER.map((level) => {
              const preset = STRICTNESS_PRESETS[level]
              const active = strictness === level
              return (
                <button
                  key={level}
                  id={`strictness-${level}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeStrictness(level)}
                  title={preset.shortDescPt}
                  className={`tap-target rounded-lg px-3 py-1.5 text-sm font-medium transition-colors sm:min-h-[38px] ${
                    active
                      ? 'bg-(--accent) text-(--accent-ink)'
                      : 'text-(--ink-muted) hover:text-(--ink)'
                  }`}
                >
                  {preset.labelPt}
                </button>
              )
            })}
          </div>

          {canInstall && (
            <button
              id="btn-install-pwa"
              type="button"
              onClick={onInstall}
              className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3 text-sm font-medium text-(--ink) transition-colors hover:bg-(--surface-hover)"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Instalar</span>
            </button>
          )}

          <button
            id="btn-toggle-theme"
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
            title={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
            className="tap-target inline-flex w-11 items-center justify-center rounded-xl border border-(--border) bg-(--surface-elevated) text-(--ink) transition-colors hover:bg-(--surface-hover)"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  )
}
