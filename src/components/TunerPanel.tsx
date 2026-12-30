import { AlertCircle, CheckCircle2, Mic, MicOff, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildFreePlayFeedback, evaluateNoteAttempt } from '../audio/feedback.ts'
import { getStrictnessConfig } from '../audio/strictness.ts'
import { playHarmonicaNote, playNylonGuitarNote } from '../audio/synthAudio.ts'
import type { CalibrationResult, InstrumentMode, StrictnessLevel } from '../audio/types.ts'
import { useAudioEngine } from '../hooks/useAudioEngine.ts'
import { GUITAR_CHORDS } from '../music/chords.ts'
import { GUITAR_STRINGS_STANDARD, findClosestOpenString, getGuitarString } from '../music/guitar.ts'
import { getHarmonicaPositionByTab } from '../music/harmonica.ts'
import { centsBetween } from '../music/notes.ts'
import { CentsMeter } from './CentsMeter.tsx'
import { FeedbackBanner } from './FeedbackBanner.tsx'
import { HarmonicaBar } from './HarmonicaBar.tsx'
import { SignalGateMeter } from './SignalGateMeter.tsx'

type TunerMode = 'chromatic' | 'guitar' | 'harmonica'

interface TunerPanelProps {
  strictness: StrictnessLevel
  defaultInstrument: InstrumentMode
  noiseFloorRms: number
  noiseGateThresholdRms: number
  calibratedAt: string | null
  onCalibrated: (result: CalibrationResult) => void
}

export function TunerPanel({
  strictness,
  defaultInstrument,
  noiseFloorRms,
  noiseGateThresholdRms,
  calibratedAt,
  onCalibrated,
}: TunerPanelProps) {
  const [tunerMode, setTunerMode] = useState<TunerMode>(
    defaultInstrument === 'guitar' ? 'guitar' : 'chromatic',
  )
  const [selectedGuitarString, setSelectedGuitarString] = useState<6 | 5 | 4 | 3 | 2 | 1 | null>(
    null,
  )
  const [tunedStrings, setTunedStrings] = useState<number[]>([])
  const [selectedHarmonicaTab, setSelectedHarmonicaTab] = useState<string | null>(null)
  const inTuneTimerRef = useRef<number | null>(null)

  const engineInstrument: InstrumentMode =
    tunerMode === 'harmonica' ? 'harmonica' : 'guitar'

  const engine = useAudioEngine({
    instrument: engineInstrument,
    guitarSubMode: 'note',
    strictness,
    noiseGateThresholdRms,
    harmonicaExpectedTab: selectedHarmonicaTab,
    activeChord: GUITAR_CHORDS[0],
    onCalibrated,
  })

  const strictCfg = getStrictnessConfig(strictness)
  const activeFrame = engine.frame?.isActive ? engine.frame : null

  const guitarTarget = useMemo(() => {
    if (tunerMode !== 'guitar') return null
    if (selectedGuitarString !== null) return getGuitarString(selectedGuitarString)
    if (activeFrame?.note) {
      return findClosestOpenString(activeFrame.note.midi).stringDef
    }
    return null
  }, [tunerMode, selectedGuitarString, activeFrame])

  const harmonicaTarget =
    tunerMode === 'harmonica' && selectedHarmonicaTab
      ? getHarmonicaPositionByTab(selectedHarmonicaTab) ?? null
      : null

  const effectiveTolerance =
    tunerMode === 'harmonica' && (harmonicaTarget?.isBend || activeFrame?.harmonica?.primary.isBend)
      ? strictCfg.bendToleranceCents
      : strictCfg.pitchToleranceCents

  const displayedCents = useMemo(() => {
    if (!activeFrame || activeFrame.frequencyHz === null) return null
    if (tunerMode === 'guitar' && guitarTarget) {
      return Math.round(centsBetween(activeFrame.frequencyHz, guitarTarget.frequencyHz))
    }
    if (tunerMode === 'harmonica' && harmonicaTarget) {
      return Math.round(centsBetween(activeFrame.frequencyHz, harmonicaTarget.frequencyHz))
    }
    return activeFrame.note?.cents ?? null
  }, [activeFrame, tunerMode, guitarTarget, harmonicaTarget])

  // Marca corda do violão como afinada quando mantida dentro da tolerância por 500ms
  useEffect(() => {
    if (
      tunerMode !== 'guitar' ||
      !guitarTarget ||
      !activeFrame ||
      displayedCents === null ||
      Math.abs(displayedCents) > effectiveTolerance ||
      tunedStrings.includes(guitarTarget.stringNumber)
    ) {
      if (inTuneTimerRef.current !== null) {
        window.clearTimeout(inTuneTimerRef.current)
        inTuneTimerRef.current = null
      }
      return
    }
    if (inTuneTimerRef.current === null) {
      const targetNum = guitarTarget.stringNumber
      inTuneTimerRef.current = window.setTimeout(() => {
        setTunedStrings((prev) => (prev.includes(targetNum) ? prev : [...prev, targetNum]))
        inTuneTimerRef.current = null
      }, 450)
    }
  }, [tunerMode, guitarTarget, activeFrame, displayedCents, effectiveTolerance, tunedStrings])

  useEffect(() => {
    return () => {
      if (inTuneTimerRef.current !== null) {
        window.clearTimeout(inTuneTimerRef.current)
      }
    }
  }, [])

  const feedback = useMemo(() => {
    if (tunerMode === 'guitar' && guitarTarget) {
      return evaluateNoteAttempt({
        instrument: 'guitar',
        strictness,
        frame: engine.frame,
        targetHz: guitarTarget.frequencyHz,
        targetLabel: `${guitarTarget.label} corda (${guitarTarget.displayNote})`,
      })
    }
    if (tunerMode === 'harmonica' && harmonicaTarget) {
      return evaluateNoteAttempt({
        instrument: 'harmonica',
        strictness,
        frame: engine.frame,
        targetHz: harmonicaTarget.frequencyHz,
        targetTab: harmonicaTarget.tab,
        targetLabel: `${harmonicaTarget.tab} (${harmonicaTarget.displayNote})`,
        isBend: harmonicaTarget.isBend,
      })
    }
    return buildFreePlayFeedback(engineInstrument, strictness, engine.frame)
  }, [tunerMode, guitarTarget, harmonicaTarget, strictness, engine.frame, engineInstrument])

  const playReference = useCallback(() => {
    if (tunerMode === 'harmonica' && harmonicaTarget) {
      playHarmonicaNote(harmonicaTarget.frequencyHz, 0.9)
      return
    }
    if (tunerMode === 'guitar') {
      const str = guitarTarget ?? getGuitarString(6)
      playNylonGuitarNote(str.frequencyHz, 1.5)
      return
    }
    playNylonGuitarNote(440, 1.2)
  }, [tunerMode, harmonicaTarget, guitarTarget])

  const noteDisplay =
    activeFrame?.note?.displayLabel ??
    (tunerMode === 'guitar' && guitarTarget
      ? guitarTarget.displayNote
      : tunerMode === 'harmonica' && harmonicaTarget
        ? harmonicaTarget.displayNote
        : '— / —')

  const equivalentTabs = activeFrame?.harmonica?.isEquivalent
    ? [
        activeFrame.harmonica.primary.tab,
        ...activeFrame.harmonica.alternatives.map((a) => a.tab),
      ]
    : []

  return (
    <div className="space-y-4">
      <section className="studio-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-(--ink)">Afinador</h2>
            <p className="text-xs text-(--ink-muted)">
              Cromático, violão corda por corda e conferência de afinação e bends na gaita em Dó.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={playReference}
              className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3.5 text-sm font-medium text-(--ink) hover:bg-(--surface-hover)"
            >
              <Volume2 className="h-4 w-4 text-(--accent)" aria-hidden="true" />
              Ouvir referência
            </button>
            <button
              id="btn-tuner-mic"
              type="button"
              onClick={() => {
                if (engine.isRunning) {
                  void engine.stop()
                } else {
                  void engine.start()
                }
              }}
              className="tap-target inline-flex items-center gap-2 rounded-xl px-4 text-sm font-semibold"
              style={{
                backgroundColor: engine.isRunning ? 'var(--err-soft)' : 'var(--accent)',
                color: engine.isRunning ? 'var(--err)' : 'var(--accent-ink)',
                border: engine.isRunning ? '1px solid var(--err)' : '1px solid transparent',
              }}
            >
              {engine.isRunning ? (
                <>
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                  Parar
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  Ativar microfone
                </>
              )}
            </button>
          </div>
        </div>

        {/* Seletor de modo */}
        <div
          role="tablist"
          aria-label="Modo do afinador"
          className="mt-4 inline-flex flex-wrap rounded-xl border border-(--border) bg-(--surface-elevated) p-1"
        >
          {(
            [
              { id: 'chromatic', label: 'Cromático' },
              { id: 'guitar', label: 'Violão (cordas)' },
              { id: 'harmonica', label: 'Gaita em Dó (bends)' },
            ] as const
          ).map((item) => {
            const active = tunerMode === item.id
            return (
              <button
                key={item.id}
                id={`tuner-mode-${item.id}`}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTunerMode(item.id)}
                className={`tap-target rounded-lg px-3.5 text-sm font-medium transition-colors sm:min-h-[38px] ${
                  active
                    ? 'bg-(--surface) text-(--ink)'
                    : 'text-(--ink-muted) hover:text-(--ink)'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        {engine.micError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-(--err) bg-(--err-soft) px-4 py-3 text-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-(--err)" aria-hidden="true" />
            <p className="text-(--ink)">{engine.micError.messagePt}</p>
          </div>
        )}

        {/* Nota grande + medidor */}
        <div className="mt-5 grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <span className="text-xs font-medium text-(--ink-muted)">
              {activeFrame ? 'Nota detectada' : 'Referência / aguardando som'}
            </span>
            <div
              className="mt-1 font-mono text-5xl font-bold tracking-tight tabular-nums sm:text-6xl"
              style={{ color: activeFrame ? 'var(--ink)' : 'var(--ink-subtle)' }}
            >
              {noteDisplay}
            </div>
            {tunerMode === 'harmonica' && (activeFrame?.harmonica?.primary ?? harmonicaTarget) && (
              <p className="mt-2 font-mono text-sm font-semibold text-(--accent)">
                {(activeFrame?.harmonica?.primary ?? harmonicaTarget)?.tab} · Furo{' '}
                {(activeFrame?.harmonica?.primary ?? harmonicaTarget)?.hole}{' '}
                {(activeFrame?.harmonica?.primary ?? harmonicaTarget)?.arrowWithBend} ·{' '}
                {(activeFrame?.harmonica?.primary ?? harmonicaTarget)?.shortTechniquePt}
              </p>
            )}
            {tunerMode === 'guitar' && guitarTarget && (
              <p className="mt-2 font-mono text-sm text-(--ink-muted)">
                Alvo: {guitarTarget.label} corda ({guitarTarget.frequencyHz.toFixed(1)} Hz)
              </p>
            )}
          </div>

          <div className="lg:col-span-7">
            <CentsMeter
              cents={displayedCents}
              toleranceCents={effectiveTolerance}
              isActive={Boolean(activeFrame)}
              stability={activeFrame?.stability ?? 0}
              isStable={activeFrame?.isStable ?? false}
              clarity={activeFrame?.clarity ?? 0}
              frequencyHz={activeFrame?.frequencyHz ?? null}
            />
          </div>
        </div>

        <div className="mt-5">
          <FeedbackBanner feedback={feedback} />
        </div>
      </section>

      {tunerMode === 'guitar' && (
        <section className="studio-panel rounded-2xl p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-(--ink)">
                Cordas do violão de nylon (destro)
              </h3>
              <p className="text-xs text-(--ink-muted)">
                Deixe em automático ou toque em uma corda para travar o alvo e ouvir a referência.
              </p>
            </div>
            {tunedStrings.length > 0 && (
              <button
                type="button"
                onClick={() => setTunedStrings([])}
                className="rounded-lg border border-(--border-strong) px-2.5 py-1 text-xs text-(--ink) hover:bg-(--surface-hover)"
              >
                Limpar marcas ({tunedStrings.length}/6)
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {GUITAR_STRINGS_STANDARD.map((str) => {
              const isSelected = selectedGuitarString === str.stringNumber
              const isAutoTarget =
                selectedGuitarString === null && guitarTarget?.stringNumber === str.stringNumber
              const isTuned = tunedStrings.includes(str.stringNumber)
              return (
                <button
                  key={str.stringNumber}
                  type="button"
                  onClick={() => {
                    const next = isSelected ? null : str.stringNumber
                    setSelectedGuitarString(next)
                    playNylonGuitarNote(str.frequencyHz, 1.3)
                  }}
                  className="tap-target relative flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 transition-colors"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--accent)'
                      : isAutoTarget
                        ? 'var(--accent-soft)'
                        : isTuned
                          ? 'var(--ok-soft)'
                          : 'var(--surface-elevated)',
                    color: isSelected
                      ? 'var(--accent-ink)'
                      : isTuned
                        ? 'var(--ok)'
                        : 'var(--ink)',
                    borderColor: isSelected || isAutoTarget
                      ? 'var(--accent)'
                      : isTuned
                        ? 'var(--ok)'
                        : 'var(--border)',
                  }}
                >
                  {isTuned && (
                    <CheckCircle2
                      className="absolute top-1.5 right-1.5 h-3.5 w-3.5"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-mono text-xs opacity-80">{str.label}</span>
                  <span className="font-mono text-lg font-bold">
                    {str.stringNumber === 1 ? 'e4' : str.noteIntl}
                  </span>
                  <span className="font-mono text-[11px] opacity-80 tabular-nums">
                    {str.frequencyHz.toFixed(1)} Hz
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {tunerMode === 'harmonica' && (
        <HarmonicaBar
          activePosition={activeFrame?.harmonica?.primary ?? null}
          equivalentTabs={equivalentTabs}
          targetTab={selectedHarmonicaTab}
          onSelectTargetTab={(tab) => {
            setSelectedHarmonicaTab(tab)
            if (tab) {
              const pos = getHarmonicaPositionByTab(tab)
              if (pos) playHarmonicaNote(pos.frequencyHz, 0.75)
            }
          }}
        />
      )}

      <SignalGateMeter
        liveRms={engine.liveRms}
        liveDbfs={engine.liveDbfs}
        noiseFloorRms={noiseFloorRms}
        noiseGateThresholdRms={noiseGateThresholdRms}
        calibratedAt={calibratedAt}
        isCalibrating={engine.isCalibrating}
        calibrationProgress={engine.calibrationProgress}
        lastCalibration={engine.lastCalibration}
        onCalibrate={() => {
          void engine.startCalibration()
        }}
      />
    </div>
  )
}
