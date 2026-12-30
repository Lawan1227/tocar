import { CheckCircle2, Mic, MicOff, Play, SkipForward } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { evaluateNoteAttempt } from '../audio/feedback.ts'
import { getStrictnessConfig } from '../audio/strictness.ts'
import type { CalibrationResult, InstrumentMode, StrictnessLevel } from '../audio/types.ts'
import { useAudioEngine } from '../hooks/useAudioEngine.ts'
import { getStepTargetFrequency } from '../lessons/lessonEngine.ts'
import {
  computeUnlockedLessonsFromPlacement,
  getPlacementChallenges,
} from '../lessons/placementTest.ts'
import { GUITAR_CHORDS, getGuitarChordById } from '../music/chords.ts'
import { getHarmonicaPositionByTab } from '../music/harmonica.ts'
import { CentsMeter } from './CentsMeter.tsx'
import { FeedbackBanner } from './FeedbackBanner.tsx'
import { GuitarChordDiagram } from './GuitarChordDiagram.tsx'

interface PlacementTestCardProps {
  instrument: InstrumentMode
  alreadyDone: boolean
  currentLevel: number
  strictness: StrictnessLevel
  noiseGateThresholdRms: number
  onCalibrated: (result: CalibrationResult) => void
  onComplete: (unlockedCount: number) => void
}

export function PlacementTestCard({
  instrument,
  alreadyDone,
  currentLevel,
  strictness,
  noiseGateThresholdRms,
  onCalibrated,
  onComplete,
}: PlacementTestCardProps) {
  const [testing, setTesting] = useState(false)
  const [idx, setIdx] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const holdStartRef = useRef<number | null>(null)
  const completedChordRef = useRef<string | null>(null)

  const challenges = useMemo(() => getPlacementChallenges(instrument), [instrument])
  const current = challenges[idx] ?? null
  const activeChord = useMemo(() => {
    if (current?.step.type === 'guitar_chord') {
      return getGuitarChordById(current.step.chordId) ?? GUITAR_CHORDS[0]
    }
    return GUITAR_CHORDS[0]
  }, [current])

  const engine = useAudioEngine({
    instrument,
    guitarSubMode: current?.step.type === 'guitar_chord' ? 'arpeggio' : 'note',
    strictness,
    noiseGateThresholdRms,
    harmonicaExpectedTab:
      current?.step.type === 'harmonica_note' ? current.step.tab : null,
    activeChord,
    onCalibrated,
  })

  const strictCfg = getStrictnessConfig(strictness)
  const activeFrame = engine.frame?.isActive ? engine.frame : null

  const finishChallenge = (wasCorrect: boolean) => {
    holdStartRef.current = null
    completedChordRef.current = null
    const nextCorrect = correctCount + (wasCorrect ? 1 : 0)
    if (idx + 1 >= challenges.length) {
      void engine.stop()
      setTesting(false)
      setIdx(0)
      setCorrectCount(0)
      onComplete(computeUnlockedLessonsFromPlacement(nextCorrect))
    } else {
      setCorrectCount(nextCorrect)
      setIdx((prev) => prev + 1)
      engine.resetArpeggio()
    }
  }

  const targetHz = current ? getStepTargetFrequency(current.step) : null
  const feedback = useMemo(() => {
    if (!current || !testing) return null
    if (current.step.type === 'guitar_chord') {
      return engine.arpeggioState.feedback
    }
    if (targetHz === null) return null
    return evaluateNoteAttempt({
      instrument,
      strictness,
      frame: engine.frame,
      targetHz,
      targetTab: current.step.type === 'harmonica_note' ? current.step.tab : null,
      targetLabel: current.step.labelPt,
      isBend: current.step.type === 'harmonica_note' && Boolean(current.step.isBend),
    })
  }, [current, testing, engine.arpeggioState.feedback, engine.frame, instrument, strictness, targetHz])

  // Avança automaticamente quando o usuário acerta o desafio prático
  useEffect(() => {
    if (!testing || !current) return
    if (current.step.type === 'guitar_chord') {
      if (engine.arpeggioState.completed && completedChordRef.current !== current.id) {
        completedChordRef.current = current.id
        const t = window.setTimeout(() => finishChallenge(true), 350)
        return () => window.clearTimeout(t)
      }
      return
    }
    if (feedback?.status === 'correct') {
      const now = performance.now()
      if (holdStartRef.current === null) {
        holdStartRef.current = now
      } else if (now - holdStartRef.current >= Math.max(180, strictCfg.minHoldMs)) {
        finishChallenge(true)
      }
    } else {
      holdStartRef.current = null
    }
  })

  if (!testing) {
    return (
      <section className="studio-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-(--ink)">
                Teste de nível — {instrument === 'harmonica' ? 'Gaita em Dó' : 'Violão Nylon'}
              </h2>
              {alreadyDone && (
                <span className="inline-flex items-center gap-1 rounded-md bg-(--ok-soft) px-2 py-0.5 text-xs font-medium text-(--ok)">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Concluído (lição {currentLevel + 1})
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-(--ink-muted)">
              {alreadyDone
                ? 'Você pode refazer a avaliação ou começar diretamente do zero a qualquer momento.'
                : 'Escolha começar do zero ou faça 3 desafios rápidos no microfone para liberar o ponto ideal da trilha.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              id={`btn-zero-${instrument}`}
              type="button"
              onClick={() => onComplete(0)}
              className="tap-target rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3.5 text-sm font-medium text-(--ink) hover:bg-(--surface-hover)"
            >
              Estou começando do zero
            </button>
            <button
              id={`btn-placement-${instrument}`}
              type="button"
              onClick={() => {
                setIdx(0)
                setCorrectCount(0)
                setTesting(true)
                void engine.start()
              }}
              className="tap-target inline-flex items-center gap-1.5 rounded-xl bg-(--accent) px-4 text-sm font-semibold text-(--accent-ink)"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              {alreadyDone ? 'Refazer avaliação' : 'Avaliação prática'}
            </button>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="studio-panel space-y-4 rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-xs text-(--accent)">
            Desafio {idx + 1} de {challenges.length}
          </span>
          <h2 className="text-base font-semibold text-(--ink)">{current?.promptPt}</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => (engine.isRunning ? void engine.stop() : void engine.start())}
            className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3 text-xs font-semibold text-(--ink)"
          >
            {engine.isRunning ? (
              <>
                <MicOff className="h-4 w-4 text-(--err)" aria-hidden="true" />
                Pausar
              </>
            ) : (
              <>
                <Mic className="h-4 w-4 text-(--accent)" aria-hidden="true" />
                Ativar mic
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              void engine.stop()
              setTesting(false)
            }}
            className="tap-target rounded-xl border border-(--border) px-3 text-xs text-(--ink-muted) hover:text-(--ink)"
          >
            Cancelar
          </button>
        </div>
      </div>

      {current?.step.type === 'guitar_chord' ? (
        <div className="flex justify-center">
          <GuitarChordDiagram
            chord={activeChord}
            stringStatuses={engine.arpeggioState.stringStatuses}
          />
        </div>
      ) : (
        <div className="space-y-2">
          {current?.step.type === 'harmonica_note' && (
            <div className="font-mono text-sm text-(--ink-muted)">
              Alvo: {current.step.tab} ·{' '}
              {getHarmonicaPositionByTab(current.step.tab)?.displayNote}
            </div>
          )}
          <CentsMeter
            cents={activeFrame?.note?.cents ?? null}
            toleranceCents={
              current?.step.type === 'harmonica_note' && current.step.isBend
                ? strictCfg.bendToleranceCents
                : strictCfg.pitchToleranceCents
            }
            isActive={Boolean(activeFrame)}
            stability={activeFrame?.stability ?? 0}
            isStable={activeFrame?.isStable ?? false}
            clarity={activeFrame?.clarity ?? 0}
            frequencyHz={activeFrame?.frequencyHz ?? null}
          />
        </div>
      )}

      {feedback && <FeedbackBanner feedback={feedback} />}

      <div className="flex flex-wrap justify-between gap-2">
        <span className="text-xs text-(--ink-muted)">
          Acertos até agora: <strong className="font-mono text-(--ink)">{correctCount}</strong>
        </span>
        <button
          type="button"
          onClick={() => finishChallenge(false)}
          className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3.5 text-sm font-medium text-(--ink)"
        >
          <SkipForward className="h-4 w-4" aria-hidden="true" />
          Não sei / Pular este
        </button>
      </div>
    </section>
  )
}
