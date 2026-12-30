import type { CalibrationResult, InstrumentMode, StrictnessLevel } from '../audio/types.ts'
import { MetronomePanel } from './MetronomePanel.tsx'
import { TunerPanel } from './TunerPanel.tsx'

interface TunerMetronomeViewProps {
  strictness: StrictnessLevel
  defaultInstrument: InstrumentMode
  noiseFloorRms: number
  noiseGateThresholdRms: number
  calibratedAt: string | null
  onCalibrated: (result: CalibrationResult) => void
}

export function TunerMetronomeView({
  strictness,
  defaultInstrument,
  noiseFloorRms,
  noiseGateThresholdRms,
  calibratedAt,
  onCalibrated,
}: TunerMetronomeViewProps) {
  return (
    <div className="space-y-5">
      <TunerPanel
        strictness={strictness}
        defaultInstrument={defaultInstrument}
        noiseFloorRms={noiseFloorRms}
        noiseGateThresholdRms={noiseGateThresholdRms}
        calibratedAt={calibratedAt}
        onCalibrated={onCalibrated}
      />
      <MetronomePanel />
    </div>
  )
}
