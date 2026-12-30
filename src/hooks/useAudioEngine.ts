import { useCallback, useEffect, useRef, useState } from 'react'
import { ArpeggioChecker } from '../audio/arpeggioChecker.ts'
import { detectChordExperimental } from '../audio/chordDetector.ts'
import { computeRms, rmsToDbfs } from '../audio/fft.ts'
import {
  startMicrophoneCapture,
  type MicrophoneError,
  type MicrophoneSession,
} from '../audio/microphone.ts'
import {
  DEFAULT_CALIBRATION_DURATION_MS,
  NoiseCalibrator,
} from '../audio/noiseCalibration.ts'
import { OnsetDetector } from '../audio/onsetDetector.ts'
import { PitchTracker } from '../audio/pitchDetector.ts'
import type {
  ArpeggioState,
  CalibrationResult,
  ChordDetectionResult,
  InstrumentMode,
  OnsetEvent,
  PitchFrameResult,
  StrictnessLevel,
} from '../audio/types.ts'
import type { GuitarChord } from '../music/chords.ts'

export type GuitarSubMode = 'note' | 'arpeggio' | 'experimental_chord'

export interface AudioEngineConfig {
  instrument: InstrumentMode
  guitarSubMode: GuitarSubMode
  strictness: StrictnessLevel
  noiseGateThresholdRms: number
  harmonicaExpectedTab: string | null
  activeChord: GuitarChord
  onCalibrated: (result: CalibrationResult) => void
}

export interface AudioEngineState {
  isRunning: boolean
  isStarting: boolean
  sampleRate: number | null
  micError: MicrophoneError | null
  frame: PitchFrameResult | null
  liveRms: number
  liveDbfs: number
  isCalibrating: boolean
  calibrationProgress: number
  lastCalibration: CalibrationResult | null
  lastOnset: OnsetEvent | null
  onsetCount: number
  estimatedBpm: number | null
  arpeggioState: ArpeggioState
  chordResult: ChordDetectionResult | null
}

const BUFFER_SIZE = 4096

export function useAudioEngine(config: AudioEngineConfig) {
  const configRef = useRef<AudioEngineConfig>(config)
  useEffect(() => {
    configRef.current = config
  }, [config])

  const sessionRef = useRef<MicrophoneSession | null>(null)
  const rafRef = useRef<number | null>(null)
  const lastUiCommitRef = useRef<number>(0)
  const lastChromaCommitRef = useRef<number>(0)

  const trackerRef = useRef<PitchTracker>(
    new PitchTracker({
      bufferSize: BUFFER_SIZE,
      mode: config.instrument,
      strictness: config.strictness,
      noiseGateThresholdRms: config.noiseGateThresholdRms,
    }),
  )
  const onsetRef = useRef<OnsetDetector>(
    new OnsetDetector({
      fftSize: 2048,
      refractoryMs: 110,
      noiseGateThresholdRms: config.noiseGateThresholdRms,
    }),
  )
  const calibratorRef = useRef<NoiseCalibrator>(
    new NoiseCalibrator(DEFAULT_CALIBRATION_DURATION_MS),
  )
  const arpeggioRef = useRef<ArpeggioChecker>(new ArpeggioChecker(config.activeChord))
  const onsetTimestampsRef = useRef<number[]>([])
  const lastHarmonicaHoleRef = useRef<number | null>(null)

  const [state, setState] = useState<AudioEngineState>(() => ({
    isRunning: false,
    isStarting: false,
    sampleRate: null,
    micError: null,
    frame: null,
    liveRms: 0,
    liveDbfs: -120,
    isCalibrating: false,
    calibrationProgress: 0,
    lastCalibration: null,
    lastOnset: null,
    onsetCount: 0,
    estimatedBpm: null,
    arpeggioState: new ArpeggioChecker(config.activeChord).getState(),
    chordResult: null,
  }))

  // Sincroniza parâmetros dinâmicos sem reiniciar o stream do microfone
  useEffect(() => {
    trackerRef.current.setMode(config.instrument)
    trackerRef.current.setStrictness(config.strictness)
    trackerRef.current.setNoiseGate(config.noiseGateThresholdRms)
    trackerRef.current.setHarmonicaContext({
      expectedTab: config.harmonicaExpectedTab,
      lastHole: lastHarmonicaHoleRef.current,
    })
    onsetRef.current.setNoiseGate(config.noiseGateThresholdRms)
  }, [
    config.instrument,
    config.strictness,
    config.noiseGateThresholdRms,
    config.harmonicaExpectedTab,
  ])

  useEffect(() => {
    arpeggioRef.current.setChord(config.activeChord)
    setState((prev) => ({
      ...prev,
      arpeggioState: arpeggioRef.current.getState(),
    }))
  }, [config.activeChord])

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const stop = useCallback(async () => {
    stopLoop()
    calibratorRef.current.reset()
    trackerRef.current.reset()
    onsetRef.current.reset()
    onsetTimestampsRef.current = []
    const session = sessionRef.current
    sessionRef.current = null
    if (session) {
      await session.stop()
    }
    setState((prev) => ({
      ...prev,
      isRunning: false,
      isStarting: false,
      isCalibrating: false,
      calibrationProgress: 0,
      frame: null,
      liveRms: 0,
      liveDbfs: -120,
      chordResult: null,
    }))
  }, [stopLoop])

  const runAnalysisLoop = useCallback(() => {
    const tick = (nowMs: number) => {
      const session = sessionRef.current
      if (!session) return

      const cfg = configRef.current
      session.analyser.getFloatTimeDomainData(session.timeDomainBuffer)
      const samples = session.timeDomainBuffer
      const rawRms = computeRms(samples)
      const rawDbfs = rmsToDbfs(rawRms)

      // 1. Calibração de ruído ambiente (se ativa)
      if (calibratorRef.current.isRunning()) {
        const cal = calibratorRef.current.addSample(rawRms, nowMs)
        if (cal.done && cal.result) {
          trackerRef.current.setNoiseGate(cal.result.noiseGateThresholdRms)
          onsetRef.current.setNoiseGate(cal.result.noiseGateThresholdRms)
          cfg.onCalibrated(cal.result)
          setState((prev) => ({
            ...prev,
            liveRms: rawRms,
            liveDbfs: rawDbfs,
            isCalibrating: false,
            calibrationProgress: 1,
            lastCalibration: cal.result,
          }))
        } else if (nowMs - lastUiCommitRef.current >= 50) {
          lastUiCommitRef.current = nowMs
          setState((prev) => ({
            ...prev,
            liveRms: rawRms,
            liveDbfs: rawDbfs,
            isCalibrating: true,
            calibrationProgress: cal.progress,
          }))
        }
        rafRef.current = requestAnimationFrame(tick)
        return
      }

      // 2. Detecção de pitch monofônico
      trackerRef.current.setHarmonicaContext({
        expectedTab: cfg.harmonicaExpectedTab,
        lastHole: lastHarmonicaHoleRef.current,
      })
      const frame = trackerRef.current.processFrame(samples, session.sampleRate, nowMs)
      if (frame.isActive && frame.harmonica) {
        lastHarmonicaHoleRef.current = frame.harmonica.primary.hole
      }

      // 3. Detecção de ataques rítmicos (onsets)
      const onset = onsetRef.current.processFrame(samples, nowMs)
      let newEstimatedBpm: number | null | undefined
      let onsetTriggered = false
      if (onset) {
        onsetTriggered = true
        const list = onsetTimestampsRef.current
        list.push(onset.timestampMs)
        while (list.length > 6) list.shift()
        if (list.length >= 2) {
          const diffs: number[] = []
          for (let i = 1; i < list.length; i++) {
            const d = list[i] - list[i - 1]
            if (d >= 200 && d <= 2000) diffs.push(d)
          }
          if (diffs.length > 0) {
            const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length
            newEstimatedBpm = Math.round(60000 / avgMs)
          }
        }
      }

      // 4. Conferência de arpejo corda por corda (quando no modo violão → arpejo)
      let nextArpeggio: ArpeggioState | undefined
      if (cfg.instrument === 'guitar' && cfg.guitarSubMode === 'arpeggio') {
        nextArpeggio = arpeggioRef.current.processFrame(frame, cfg.strictness, nowMs)
      }

      // 5. Detecção experimental de acorde inteiro via chromagrama FFT (~12 fps)
      let nextChord: ChordDetectionResult | undefined
      if (
        cfg.instrument === 'guitar' &&
        cfg.guitarSubMode === 'experimental_chord' &&
        nowMs - lastChromaCommitRef.current >= 85
      ) {
        lastChromaCommitRef.current = nowMs
        nextChord = detectChordExperimental(
          samples,
          session.sampleRate,
          cfg.noiseGateThresholdRms,
        )
      }

      if (onsetTriggered || nextChord !== undefined || nowMs - lastUiCommitRef.current >= 33) {
        lastUiCommitRef.current = nowMs
        setState((prev) => ({
          ...prev,
          frame,
          liveRms: rawRms,
          liveDbfs: rawDbfs,
          lastOnset: onset ?? prev.lastOnset,
          onsetCount: onsetTriggered ? prev.onsetCount + 1 : prev.onsetCount,
          estimatedBpm: newEstimatedBpm !== undefined ? newEstimatedBpm : prev.estimatedBpm,
          arpeggioState: nextArpeggio ?? prev.arpeggioState,
          chordResult: nextChord !== undefined ? nextChord : prev.chordResult,
        }))
      }

      rafRef.current = requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)
  }, [])

  const start = useCallback(async () => {
    if (sessionRef.current) return
    setState((prev) => ({ ...prev, isStarting: true, micError: null }))
    try {
      const session = await startMicrophoneCapture(BUFFER_SIZE)
      sessionRef.current = session
      trackerRef.current.reset()
      onsetRef.current.reset()
      setState((prev) => ({
        ...prev,
        isStarting: false,
        isRunning: true,
        sampleRate: session.sampleRate,
        micError: null,
      }))
      runAnalysisLoop()
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isStarting: false,
        isRunning: false,
        micError: err as MicrophoneError,
      }))
    }
  }, [runAnalysisLoop])

  const startCalibration = useCallback(async () => {
    if (!sessionRef.current) {
      await start()
    }
    if (!sessionRef.current) return
    calibratorRef.current.start(performance.now())
    setState((prev) => ({
      ...prev,
      isCalibrating: true,
      calibrationProgress: 0,
    }))
  }, [start])

  const resetArpeggio = useCallback(() => {
    arpeggioRef.current.reset()
    setState((prev) => ({
      ...prev,
      arpeggioState: arpeggioRef.current.getState(),
    }))
  }, [])

  useEffect(() => {
    return () => {
      stopLoop()
      if (sessionRef.current) {
        void sessionRef.current.stop()
        sessionRef.current = null
      }
    }
  }, [stopLoop])

  return {
    ...state,
    start,
    stop,
    startCalibration,
    resetArpeggio,
  }
}
