import { CheckCircle2, Mic, MicOff, SkipForward, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { evaluateNoteAttempt } from '../audio/feedback.ts'
import { getStrictnessConfig } from '../audio/strictness.ts'
import type { CalibrationResult, StrictnessLevel } from '../audio/types.ts'
import {
  recordPracticeSession,
  reduceMistakeAfterSuccess,
} from '../db/tocarDb.ts'
import { useAudioEngine } from '../hooks/useAudioEngine.ts'
import { GUITAR_CHORDS, getGuitarChordById } from '../music/chords.ts'
import type { ReviewItem } from '../progress/reviewQueue.ts'
import { CentsMeter } from './CentsMeter.tsx'
import { FeedbackBanner } from './FeedbackBanner.tsx'
import { GuitarChordDiagram } from './GuitarChordDiagram.tsx'

interface ReviewSessionModalProps {
  items: readonly ReviewItem[]
  strictness: StrictnessLevel
  noiseGateThresholdRms: number
  onCalibrated: (result: CalibrationResult) => void
  onClose: () => void
  onUpdated: () => void
}

export function ReviewSessionModal({
  items,
  strictness,
  noiseGateThresholdRms,
  onCalibrated,
  onClose,
  onUpdated,
}: ReviewSessionModalProps) {
  const [idx, setIdx] = useState(0)
  const [cleared, setCleared] = useState(0)
  const [done, setDone] = useState(false)
  const sessionStartRef = useRef<number>(0)
  const holdStartRef = useRef<number | null>(null)
  const guardRef = useRef<number>(-1)

  useEffect(() => {
    sessionStartRef.current = Date.now()
  }, [])

  const current = items[idx] ?? null
  const activeChord = useMemo(() => {
    if (current?.chordId) return getGuitarChordById(current.chordId) ?? GUITAR_CHORDS[0]
    return GUITAR_CHORDS[0]
  }, [current])

  const engine = useAudioEngine({
    instrument: current?.instrument ?? 'harmonica',
    guitarSubMode: current?.chordId ? 'arpeggio' : 'note',
    strictness,
    noiseGateThresholdRms,
    harmonicaExpectedTab: current?.harmonicaTab ?? null,
    activeChord,
    onCalibrated,
  })

  const strictCfg = getStrictnessConfig(strictness)
  const activeFrame = engine.frame?.isActive ? engine.frame : null

  const feedback = useMemo(() => {
    if (!current) return null
    if (current.chordId) return engine.arpeggioState.feedback
    if (!current.targetHz) {
      return {
        status: 'waiting' as const,
        titlePt: current.label,
        tipPt: 'Pratique este item com atenção e marque como revisado quando acertar.',
        centsDiff: null,
        timingOffsetMs: null,
        toleranceCents: strictCfg.pitchToleranceCents,
      }
    }
    return evaluateNoteAttempt({
      instrument: current.instrument,
      strictness,
      frame: engine.frame,
      targetHz: current.targetHz,
      targetTab: current.harmonicaTab ?? null,
      targetLabel: current.label,
      isBend: Boolean(current.isBend),
    })
  }, [current, engine.arpeggioState.feedback, engine.frame, strictness, strictCfg.pitchToleranceCents])

  const advance = (wasCorrect: boolean) => {
    if (!current) return
    holdStartRef.current = null
    guardRef.current = -1
    if (wasCorrect) {
      void reduceMistakeAfterSuccess(current.key)
      setCleared((prev) => prev + 1)
    }
    if (idx + 1 >= items.length) {
      void engine.stop()
      const durationSec = Math.max(5, Math.round((Date.now() - sessionStartRef.current) / 1000))
      const finalCleared = cleared + (wasCorrect ? 1 : 0)
      void recordPracticeSession({
        timestamp: new Date().toISOString(),
        instrument: current.instrument,
        type: 'review',
        durationSec,
        accuracyPct: Math.round((finalCleared / items.length) * 100),
        label: `Revisão automática (${finalCleared}/${items.length})`,
      }).then(() => {
        onUpdated()
      })
      setDone(true)
    } else {
      setIdx((prev) => prev + 1)
      engine.resetArpeggio()
    }
  }

  useEffect(() => {
    if (done || !current || !engine.isRunning) return
    if (current.chordId) {
      if (engine.arpeggioState.completed && guardRef.current !== idx) {
        guardRef.current = idx
        const t = window.setTimeout(() => advance(true), 280)
        return () => window.clearTimeout(t)
      }
      return
    }
    if (feedback?.status === 'correct') {
      const now = performance.now()
      if (holdStartRef.current === null) {
        holdStartRef.current = now
      } else if (now - holdStartRef.current >= strictCfg.minHoldMs && guardRef.current !== idx) {
        guardRef.current = idx
        advance(true)
      }
    } else {
      holdStartRef.current = null
    }
  })

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sessão de revisão automática"
    >
      <div className="studio-panel max-h-[92vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="font-mono text-xs text-(--accent)">
              {done ? 'REVISÃO CONCLUÍDA' : `ITEM ${idx + 1} DE ${items.length}`}
            </span>
            <h2 className="text-lg font-bold text-(--ink)">
              {done ? 'Excelente revisão!' : current?.label}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Fechar revisão"
            onClick={() => {
              void engine.stop()
              onUpdated()
              onClose()
            }}
            className="tap-target inline-flex w-10 items-center justify-center rounded-xl border border-(--border) bg-(--surface-elevated) text-(--ink)"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {done ? (
          <div className="space-y-4 py-4 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-(--ok)" aria-hidden="true" />
            <p className="text-sm text-(--ink)">
              Você revisou e acertou <strong>{cleared}</strong> de{' '}
              <strong>{items.length}</strong> itens prioritários.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="tap-target rounded-xl bg-(--accent) px-5 text-sm font-semibold text-(--accent-ink)"
            >
              Concluir
            </button>
          </div>
        ) : (
          <>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => (engine.isRunning ? void engine.stop() : void engine.start())}
                className="tap-target inline-flex items-center gap-1.5 rounded-xl bg-(--accent) px-4 text-sm font-semibold text-(--accent-ink)"
              >
                {engine.isRunning ? (
                  <>
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                    Pausar mic
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    Ativar mic
                  </>
                )}
              </button>
            </div>

            {current?.chordId ? (
              <div className="flex justify-center">
                <GuitarChordDiagram
                  chord={activeChord}
                  stringStatuses={engine.arpeggioState.stringStatuses}
                />
              </div>
            ) : (
              <CentsMeter
                cents={activeFrame?.note?.cents ?? null}
                toleranceCents={
                  current?.isBend ? strictCfg.bendToleranceCents : strictCfg.pitchToleranceCents
                }
                isActive={Boolean(activeFrame)}
                stability={activeFrame?.stability ?? 0}
                isStable={activeFrame?.isStable ?? false}
                clarity={activeFrame?.clarity ?? 0}
                frequencyHz={activeFrame?.frequencyHz ?? null}
              />
            )}

            {feedback && <FeedbackBanner feedback={feedback} />}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => advance(true)}
                className="tap-target rounded-xl border border-(--border-strong) bg-(--surface-elevated) px-3 text-xs font-semibold text-(--ink)"
              >
                Marcar acertado
              </button>
              <button
                type="button"
                onClick={() => advance(false)}
                className="tap-target inline-flex items-center gap-1 rounded-xl border border-(--border) px-3 text-xs text-(--ink-muted)"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                Pular
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
