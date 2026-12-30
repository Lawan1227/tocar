import { useCallback, useState } from 'react'
import type { CalibrationResult } from './audio/types.ts'
import { DetectorStudio } from './components/DetectorStudio.tsx'
import { LessonsView } from './components/LessonsView.tsx'
import { ProgressView } from './components/ProgressView.tsx'
import { SongsView } from './components/SongsView.tsx'
import { StudioHeader, type AppTab } from './components/StudioHeader.tsx'
import { TunerMetronomeView } from './components/TunerMetronomeView.tsx'
import { usePwaStatus } from './hooks/usePwaStatus.ts'
import { useSettings } from './hooks/useSettings.ts'

export function App() {
  const {
    settings,
    toggleTheme,
    setStrictness,
    setInstrument,
    saveNoiseCalibration,
    setDailyGoalMinutes,
    reloadSettings,
  } = useSettings()
  const pwa = usePwaStatus()
  const [activeTab, setActiveTab] = useState<AppTab>('detector')

  const handleCalibrated = useCallback(
    (result: CalibrationResult) => {
      saveNoiseCalibration(
        result.noiseFloorRms,
        result.noiseGateThresholdRms,
        result.calibratedAt,
      )
    },
    [saveNoiseCalibration],
  )

  return (
    <div className="min-h-screen bg-(--bg) text-(--ink)">
      <StudioHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        theme={settings.theme}
        strictness={settings.strictness}
        isOnline={pwa.isOnline}
        offlineReady={pwa.offlineReady}
        canInstall={pwa.canInstall}
        onToggleTheme={toggleTheme}
        onChangeStrictness={setStrictness}
        onInstall={() => {
          void pwa.promptInstall()
        }}
      />

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
        {activeTab === 'detector' && (
          <DetectorStudio
            settings={settings}
            onChangeInstrument={setInstrument}
            onCalibrated={handleCalibrated}
          />
        )}

        {activeTab === 'tools' && (
          <TunerMetronomeView
            strictness={settings.strictness}
            defaultInstrument={settings.instrument}
            noiseFloorRms={settings.noiseFloorRms}
            noiseGateThresholdRms={settings.noiseGateThresholdRms}
            calibratedAt={settings.calibratedAt}
            onCalibrated={handleCalibrated}
          />
        )}

        {activeTab === 'lessons' && (
          <LessonsView
            settings={settings}
            strictness={settings.strictness}
            onChangeInstrument={setInstrument}
            onCalibrated={handleCalibrated}
            onSettingsReload={reloadSettings}
          />
        )}

        {activeTab === 'songs' && (
          <SongsView
            defaultInstrument={settings.instrument}
            strictness={settings.strictness}
            noiseGateThresholdRms={settings.noiseGateThresholdRms}
            onCalibrated={handleCalibrated}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressView
            settings={settings}
            strictness={settings.strictness}
            onChangeDailyGoal={setDailyGoalMinutes}
            onCalibrated={handleCalibrated}
            onSettingsReload={reloadSettings}
          />
        )}
      </main>
    </div>
  )
}

export default App
