import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEFAULT_SETTINGS,
  getOrCreateSettings,
  updateSettings,
  type InstrumentMode,
  type StrictnessLevel,
  type ThemeMode,
  type UserSettings,
} from '../db/tocarDb.ts'

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return
  document.documentElement.setAttribute('data-theme', theme)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', theme === 'light' ? '#F6F5F1' : '#0B0D10')
  }
  try {
    localStorage.setItem('tocar-theme', theme)
  } catch {
    // ignora ambientes com storage restrito
  }
}

function getInitialTheme(): ThemeMode {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-theme')
    if (attr === 'light' || attr === 'dark') return attr
  }
  return DEFAULT_SETTINGS.theme
}

export function useSettings() {
  const [settings, setSettings] = useState<UserSettings>(() => ({
    ...DEFAULT_SETTINGS,
    theme: getInitialTheme(),
  }))
  const [loaded, setLoaded] = useState(false)
  const userMutatedRef = useRef(false)

  useEffect(() => {
    let active = true
    getOrCreateSettings()
      .then((stored) => {
        if (!active || userMutatedRef.current) {
          if (active) setLoaded(true)
          return
        }
        setSettings(stored)
        applyThemeToDocument(stored.theme)
        setLoaded(true)
      })
      .catch(() => {
        if (active) setLoaded(true)
      })
    return () => {
      active = false
    }
  }, [])

  const patchSettings = useCallback(async (partial: Partial<Omit<UserSettings, 'id'>>) => {
    userMutatedRef.current = true
    if (partial.theme) {
      applyThemeToDocument(partial.theme)
    }
    setSettings((prev) => ({ ...prev, ...partial }))
    try {
      await updateSettings(partial)
    } catch {
      // mantém estado em memória se IndexedDB estiver bloqueado
    }
  }, [])

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      void patchSettings({ theme })
    },
    [patchSettings],
  )

  const toggleTheme = useCallback(() => {
    void patchSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
  }, [patchSettings, settings.theme])

  const setStrictness = useCallback(
    (strictness: StrictnessLevel) => {
      void patchSettings({ strictness })
    },
    [patchSettings],
  )

  const setInstrument = useCallback(
    (instrument: InstrumentMode) => {
      void patchSettings({ instrument })
    },
    [patchSettings],
  )

  const saveNoiseCalibration = useCallback(
    (noiseFloorRms: number, noiseGateThresholdRms: number, calibratedAt: string) => {
      void patchSettings({ noiseFloorRms, noiseGateThresholdRms, calibratedAt })
    },
    [patchSettings],
  )

  const setDailyGoalMinutes = useCallback(
    (dailyGoalMinutes: number) => {
      void patchSettings({ dailyGoalMinutes })
    },
    [patchSettings],
  )

  const reloadSettings = useCallback(() => {
    getOrCreateSettings()
      .then((stored) => {
        setSettings(stored)
        applyThemeToDocument(stored.theme)
      })
      .catch(() => {})
  }, [])

  return {
    settings,
    loaded,
    setTheme,
    toggleTheme,
    setStrictness,
    setInstrument,
    saveNoiseCalibration,
    setDailyGoalMinutes,
    reloadSettings,
  }
}
